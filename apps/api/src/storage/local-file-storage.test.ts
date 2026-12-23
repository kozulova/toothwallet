import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { LocalFileStorage } from './local-file-storage.js';

describe('LocalFileStorage', () => {
  let directory: string;
  let storage: LocalFileStorage;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'toothwallet-'));
    storage = new LocalFileStorage(join(directory, 'files'));
  });
  afterEach(() => rm(directory, { recursive: true }));

  const content = Uint8Array.from([1, 2, 3]);

  it('stores, lists, reads and deletes', async () => {
    expect(await storage.list('owner/')).toEqual([]);
    await storage.put('owner/a', content);

    expect(await storage.list('owner/')).toMatchObject([{ key: 'owner/a' }]);
    expect([...(await storage.get('owner/a'))!]).toEqual([1, 2, 3]);

    await storage.delete('owner/a');
    await storage.delete('owner/a');
    expect(await storage.get('owner/a')).toBeNull();
  });

  it('never overwrites a file', async () => {
    await storage.put('owner/a', content);
    await expect(storage.put('owner/a', content)).rejects.toThrow('EEXIST');
  });

  it.skipIf(process.platform === 'win32')('lets only the current user read files', async () => {
    await storage.put('owner/a', content);
    const mode = async (path: string) => (await stat(join(directory, path))).mode & 0o777;

    expect([await mode('files'), await mode('files/owner'), await mode('files/owner/a')]).toEqual([
      0o700, 0o700, 0o600,
    ]);
  });

  it.each(['../a', 'owner/../../a', '/etc/passwd', 'owner', 'owner/a.b', ''])(
    'refuses the key %j',
    async (key) => {
      await expect(storage.get(key)).rejects.toThrow('Invalid storage key');
      await expect(storage.put(key, content)).rejects.toThrow('Invalid storage key');
      await expect(storage.delete(key)).rejects.toThrow('Invalid storage key');
    },
  );
});
