import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { Database } from './database.js';
import { FAMILY, startTestDatabase } from './test-database.test-support.js';

const UNREACHABLE = 'mongodb://127.0.0.1:1/toothwallet';
const ALL = { page: 1, pageSize: 10 };

describe('Database', () => {
  let database: Database;
  let stop: () => Promise<void>;

  beforeAll(async () => {
    ({ database, stop } = await startTestDatabase());
  });

  afterAll(() => stop?.());

  it('is available once connected', async () => {
    expect(await database.isAvailable()).toBe(true);
  });

  it('saves everything when a transaction succeeds', async () => {
    const { clinics } = database.repositories;

    await database.run(async () => {
      await clinics.create(FAMILY, { name: 'Saved A', source: 'web' });
      await clinics.create(FAMILY, { name: 'Saved B', source: 'web' });
    });

    expect((await clinics.list(FAMILY, { search: 'Saved' }, ALL)).totalItems).toBe(2);
  });

  it('saves nothing when a transaction fails', async () => {
    const { clinics } = database.repositories;

    await expect(
      database.run(async () => {
        await clinics.create(FAMILY, { name: 'Lost', source: 'web' });
        throw new Error('stop');
      }),
    ).rejects.toThrow('stop');

    expect((await clinics.list(FAMILY, { search: 'Lost' }, ALL)).totalItems).toBe(0);
  });
});

describe('Database without a server', () => {
  it('is unavailable, reports the error and closes cleanly', async () => {
    const onConnectionError = vi.fn();
    const database = new Database({ uri: UNREACHABLE, onConnectionError });

    database.connect();
    await vi.waitFor(() => expect(onConnectionError).toHaveBeenCalled(), 10_000);

    expect(await database.isAvailable()).toBe(false);
    await database.close();
  });
});
