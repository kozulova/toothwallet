import { FileService } from '@toothwallet/application';

import { run } from './run.js';

/** Finds uploaded files that no record uses. Deletes them only with `--delete`. */
await run(async ({ database, files, env }) => {
  const confirm = process.argv.includes('--delete');
  const service = new FileService(database.repositories, files);
  // Files belong to a family. The local owner may not have signed in yet.
  const families = new Set([
    env.LOCAL_OWNER_ID,
    ...(await database.repositories.families.listIds()),
  ]);
  let count = 0;
  for (const familyId of families) count += await service.removeUnused(familyId, { confirm });

  if (count === 0) return 'There are no unused files. Files from the last hour are not checked.';
  if (confirm) return `Deleted unused files: ${count}`;
  return (
    `Unused files: ${count}. Nothing was deleted.\n` +
    'They have no record in the current database. If that is the right database, run:\n' +
    '  pnpm files:clean --delete'
  );
});
