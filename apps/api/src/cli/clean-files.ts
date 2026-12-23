import { FileService } from '@toothwallet/application';

import { run } from './run.js';

/** Finds uploaded files that no record uses. Deletes them only with `--delete`. */
await run(async ({ database, files, env }) => {
  const confirm = process.argv.includes('--delete');
  const service = new FileService(database.repositories, files);
  const count = await service.removeUnused(env.LOCAL_OWNER_ID, { confirm });

  if (count === 0) return 'There are no unused files. Files from the last hour are not checked.';
  if (confirm) return `Deleted unused files: ${count}`;
  return (
    `Unused files: ${count}. Nothing was deleted.\n` +
    'They have no record in the current database. If that is the right database, run:\n' +
    '  pnpm files:clean --delete'
  );
});
