import { join } from 'node:path';

import { backupName, createBackup, restoreBackup } from '../backup/backup.js';
import { DEFAULT_BACKUP_FOLDER, typedPath } from '../backup/default-folder.js';
import { run } from './run.js';

/** pnpm restore <folder> [--replace] */
await run(
  async ({ database, files }) => {
    const args = process.argv.slice(2);
    const source = args.find((arg) => !arg.startsWith('--'));
    if (!source) throw new Error('Name the folder of the backup: pnpm restore <folder>');

    const lines: string[] = [];
    if (!(await database.isEmpty())) {
      if (!args.includes('--replace')) {
        throw new Error(
          'The database already has records, so nothing was restored.\n' +
            'To REPLACE ALL of them with the backup, add --replace. They are backed up first.',
        );
      }
      const now = new Date();
      const folder = join(DEFAULT_BACKUP_FOLDER, `${backupName(now)}-before-restore`);
      await createBackup(database, files, folder, now);
      lines.push('Your previous records were saved in:', `  ${folder}`);
    }

    const backup = await restoreBackup(database, files, typedPath(source));
    lines.push(`Restored ${backup.records} records and ${backup.files} files.`);
    if (backup.problemFiles > 0) {
      lines.push(`Warning: ${backup.problemFiles} files are missing or damaged in the backup.`);
    }
    return lines.join('\n');
  },
  { allowOldRecords: true },
);
