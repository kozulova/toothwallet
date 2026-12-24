import { join } from 'node:path';

import { backupName, createBackup } from '../backup/backup.js';
import { DEFAULT_BACKUP_FOLDER } from '../backup/default-folder.js';
import { run } from './run.js';

/** pnpm db:migrate: converts the records of an older version, after a backup. */
await run(
  async ({ database, files }) => {
    if (!(await database.hasOldRecords())) return 'Your records are up to date.';

    const now = new Date();
    const folder = join(DEFAULT_BACKUP_FOLDER, `${backupName(now)}-before-migration`);
    const backup = await createBackup(database, files, folder, now);
    const assigned = await database.convertOldRecords();

    return [
      `Saved ${backup.records} records and ${backup.files} files in:`,
      `  ${backup.folder}`,
      `Converted. ${assigned} visits, expenses and files now belong to your own profile.`,
      'To move a visit to someone else, edit it in Toothwallet.',
    ].join('\n');
  },
  { allowOldRecords: true },
);
