import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { FileStorage, StoredFile } from '@toothwallet/application';

const KEY_PATTERN = /^[\w-]+(\/[\w-]+)+$/;

/**
 * Keeps files in a private folder on this computer, readable only by the current user.
 * For object storage, add another class that implements FileStorage and choose it in
 * services.module.ts.
 */
export class LocalFileStorage implements FileStorage {
  constructor(private readonly directory: string) {}

  async put(key: string, content: Uint8Array): Promise<void> {
    const path = this.pathOf(key);
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    await writeFile(path, content, { flag: 'wx', mode: 0o600 });
  }

  async get(key: string): Promise<Uint8Array | null> {
    return readFile(this.pathOf(key)).catch(nullIfMissing);
  }

  async delete(key: string): Promise<void> {
    await rm(this.pathOf(key), { force: true });
  }

  async list(prefix: string): Promise<StoredFile[]> {
    const folder = prefix.replace(/\/$/, '');
    const names = (await readdir(join(this.directory, folder)).catch(nullIfMissing)) ?? [];
    const keys = names.map((name) => `${folder}/${name}`).filter((key) => KEY_PATTERN.test(key));
    return Promise.all(
      keys.map(async (key) => ({ key, storedAt: (await stat(this.pathOf(key))).mtime })),
    );
  }

  /** Refuses anything that could leave the folder, such as "..". */
  private pathOf(key: string): string {
    if (!KEY_PATTERN.test(key)) throw new Error('Invalid storage key');
    return join(this.directory, key);
  }
}

function nullIfMissing(error: unknown): null {
  if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
  throw error;
}
