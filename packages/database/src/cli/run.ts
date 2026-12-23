import { type BaseEnv, baseEnvSchema, loadRootEnvFile, parseEnv } from '@toothwallet/config';

import { Database } from '../database.js';

/** Runs one database command with the settings from .env, then disconnects. */
export async function run(
  command: (database: Database, env: BaseEnv) => Promise<string>,
  open = (database: Database) => database.openOrExplain(),
): Promise<void> {
  let database: Database | undefined;
  try {
    loadRootEnvFile();
    const env = parseEnv(baseEnvSchema, process.env);
    database = new Database({ uri: env.MONGODB_URI });
    await open(database);
    process.stdout.write(`${await command(database, env)}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  } finally {
    await database?.close();
  }
}
