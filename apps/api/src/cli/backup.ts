import { join } from 'node:path';

import { backupName, createBackup } from '../backup/backup.js';
import { DEFAULT_BACKUP_FOLDER, typedPath } from '../backup/default-folder.js';
import { run } from './run.js';

/** pnpm backup [folder]: saves all records and files in a new folder inside the given one. */
await run(
  async ({ database, files }) => {
    const [target] = process.argv.slice(2);
    const parent = target ? typedPath(target) : DEFAULT_BACKUP_FOLDER;
    const now = new Date();
    const backup = await createBackup(database, files, join(parent, backupName(now)), now);

    return [
      `Saved ${backup.records} records and ${backup.files} files in:`,
      `  ${backup.folder}`,
      ...(backup.problemFiles > 0
        ? [`Warning: ${backup.problemFiles} files are missing or damaged in Toothwallet itself.`]
        : []),
      'The backup is not encrypted. Keep a copy on another disk.',
    ].join('\n');
  },
  { allowOldRecords: true },
);
