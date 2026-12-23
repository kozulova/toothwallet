import { setTimeout as sleep } from 'node:timers/promises';

import { run } from './run.js';

const RETRY_DELAY_MS = 3_000;

/** With `--wait`, waits for MongoDB instead of failing. `pnpm dev` uses it. */
const wait = process.argv.includes('--wait');

await run(
  async (database) => {
    await database.syncIndexes();
    return 'Indexes are up to date.';
  },
  wait
    ? async (database) => {
        let isWaiting = false;
        while (!(await database.tryOpen())) {
          if (!isWaiting) process.stdout.write('Waiting for MongoDB. Start it with: pnpm db:up\n');
          isWaiting = true;
          await sleep(RETRY_DELAY_MS);
        }
      }
    : undefined,
);
