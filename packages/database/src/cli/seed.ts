import { seedSampleData } from '../seed.js';
import { run } from './run.js';

const reset = process.argv.includes('--reset');

await run(async (database, env) => {
  const ownerId = env.LOCAL_OWNER_ID;

  if (reset) await database.deleteAllRecords(ownerId);
  else if (await database.hasRecords(ownerId)) {
    throw new Error(
      'The database already has records, so nothing was added.\n' +
        'To DELETE ALL of them and start with sample data, run: pnpm db:seed --reset',
    );
  }

  await database.syncIndexes();
  const added = await database.run(() =>
    seedSampleData(database.repositories, ownerId, new Date()),
  );
  return `Added sample data: ${added.clinics} clinics, ${added.visits} visits, ${added.expenses} expenses.`;
});
