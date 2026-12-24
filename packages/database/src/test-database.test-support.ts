import { MongoMemoryReplSet } from 'mongodb-memory-server-core';

import { Database } from './database.js';

/** Test helper: a temporary MongoDB replica set with collections and indexes in place. */
export async function startTestDatabase(): Promise<{
  database: Database;
  stop: () => Promise<void>;
}> {
  const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const database = new Database({ uri: replicaSet.getUri('toothwallet-test') });
  await database.open();
  await database.syncIndexes();

  return {
    database,
    stop: async () => {
      await database.close();
      await replicaSet.stop();
    },
  };
}

export const FAMILY = '000000000000000000000001';
export const OTHER_FAMILY = '000000000000000000000002';
export const UNKNOWN_ID = 'ffffffffffffffffffffffff';
