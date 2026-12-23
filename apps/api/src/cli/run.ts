import type { FileStorage } from '@toothwallet/application';
import { type ApiEnv, apiEnvSchema, loadRootEnvFile, parseEnv } from '@toothwallet/config';
import { Database } from '@toothwallet/database';

import { LocalFileStorage } from '../storage/local-file-storage.js';

interface CommandContext {
  database: Database;
  files: FileStorage;
  env: ApiEnv;
}

/** Runs one command that needs records and files, prints its answer, then disconnects. */
export async function run(command: (context: CommandContext) => Promise<string>): Promise<void> {
  let database: Database | undefined;
  try {
    loadRootEnvFile();
    const env = parseEnv(apiEnvSchema, process.env);
    database = new Database({ uri: env.MONGODB_URI });
    await database.openOrExplain();
    const files = new LocalFileStorage(env.ATTACHMENTS_DIR);
    process.stdout.write(`${await command({ database, files, env })}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  } finally {
    await database?.close();
  }
}
