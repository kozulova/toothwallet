import { FileService } from '@toothwallet/application';
import { apiEnvSchema, loadRootEnvFile, parseEnv } from '@toothwallet/config';
import { Database } from '@toothwallet/database';

import { LocalFileStorage } from '../storage/local-file-storage.js';

/** Finds uploaded files that no record uses. Deletes them only with `--delete`. */
async function main(): Promise<string> {
  loadRootEnvFile();
  const env = parseEnv(apiEnvSchema, process.env);
  const confirm = process.argv.includes('--delete');
  const database = new Database({ uri: env.MONGODB_URI });
  try {
    await database.open().catch((error: unknown) => {
      throw new Error('MongoDB is not reachable. Start it with "pnpm db:up".', { cause: error });
    });
    const files = new FileService(database.repositories, new LocalFileStorage(env.ATTACHMENTS_DIR));
    const count = await files.removeUnused(env.LOCAL_OWNER_ID, { confirm });

    if (count === 0) return 'There are no unused files. Files from the last hour are not checked.';
    if (confirm) return `Deleted unused files: ${count}`;
    return (
      `Unused files: ${count}. Nothing was deleted.\n` +
      'They have no record in the current database. If that is the right database, run:\n' +
      '  pnpm files:clean --delete'
    );
  } finally {
    await database.close();
  }
}

main().then(
  (message) => process.stdout.write(`${message}\n`),
  (error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  },
);
