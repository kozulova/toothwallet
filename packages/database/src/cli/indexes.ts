import { run } from './run.js';

await run(async (database) => {
  await database.syncIndexes();
  return 'Indexes are up to date.';
});
