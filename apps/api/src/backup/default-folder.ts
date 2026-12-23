import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPOSITORY_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

/** Git ignores `data`, so a backup cannot be committed by accident. */
export const DEFAULT_BACKUP_FOLDER = join(REPOSITORY_ROOT, 'data', 'backups');

/** Paths a person types are relative to where they typed them, also when pnpm changed the folder. */
export const typedPath = (path: string): string =>
  resolve(process.env.INIT_CWD ?? process.cwd(), path);
