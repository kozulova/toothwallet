import type { FileStorage } from '@toothwallet/application';
import { loadRootEnvFile, parseEnv, type StorageEnv, storageEnvSchema } from '@toothwallet/config';
import { Database } from '@toothwallet/database';

import { LocalFileStorage } from '../storage/local-file-storage.js';

interface CommandContext {
  database: Database;
  files: FileStorage;
  env: StorageEnv;
}

/** Runs one command that needs records and files, prints its answer, then disconnects. */
export async function run(
  command: (context: CommandContext) => Promise<string>,
  options?: { allowOldRecords?: boolean },
): Promise<void> {
  let database: Database | undefined;
  try {
    loadRootEnvFile();
    const env = parseEnv(storageEnvSchema, process.env);
    database = new Database({ uri: env.MONGODB_URI });
    await database.openOrExplain(options);
    const files = new LocalFileStorage(env.ATTACHMENTS_DIR);
    process.stdout.write(`${await command({ database, files, env })}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  } finally {
    await database?.close();
  }
}
