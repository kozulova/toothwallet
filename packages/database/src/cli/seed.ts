import { seedSampleData } from '../seed.js';
import { run } from './run.js';

const reset = process.argv.includes('--reset');

await run(async (database, env) => {
  const familyId = env.LOCAL_OWNER_ID;

  if (reset) await database.deleteAllRecords(familyId);
  else if (await database.hasRecords(familyId)) {
    throw new Error(
      'The database already has records, so nothing was added.\n' +
        'To DELETE ALL of them and start with sample data, run: pnpm db:seed --reset',
    );
  }

  await database.syncIndexes();
  const familyMemberId = await database.ownProfile(familyId);
  const added = await database.run(() =>
    seedSampleData(database.repositories, { familyId, familyMemberId }, new Date()),
  );
  return `Added sample data: ${added.clinics} clinics, ${added.visits} visits, ${added.expenses} expenses.`;
});
