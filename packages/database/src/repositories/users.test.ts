import type { NewUser, Repositories } from '@toothwallet/application';
import { DuplicateRecordError } from '@toothwallet/domain';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { Database } from '../database.js';
import { startTestDatabase, UNKNOWN_ID } from '../test-database.test-support.js';

const NOW = new Date('2026-12-23T12:00:00Z');
const google = (providerId: string) => ({ provider: 'google', providerId }) as const;
const ann: NewUser = {
  email: 'Ann@Example.com',
  name: 'Ann',
  avatarUrl: null,
  identity: google('111'),
};

describe('users and sessions', () => {
  let database: Database;
  let stop: () => Promise<void>;
  let repositories: Repositories;

  beforeAll(async () => {
    ({ database, stop } = await startTestDatabase());
    ({ repositories } = database);
  });
  afterAll(() => stop?.());
  beforeEach(async () => {
    await database.models.User.deleteMany({});
    await database.models.Session.deleteMany({});
  });

  it('has its unique and expiring indexes in MongoDB', async () => {
    expect(await database.models.User.listIndexes()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: { emailNormalized: 1 }, unique: true }),
        expect.objectContaining({
          key: { 'identities.provider': 1, 'identities.providerId': 1 },
          unique: true,
        }),
      ]),
    );
    expect(await database.models.Session.listIndexes()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: { userId: 1 } }),
        expect.objectContaining({ key: { expiresAt: 1 }, expireAfterSeconds: 0 }),
      ]),
    );
  });

  it('finds a user by ID and by Google identity', async () => {
    const user = await repositories.users.create(ann);

    expect(user).toMatchObject({ email: 'Ann@Example.com', isActive: true });
    expect(await repositories.users.findById(user.id)).toEqual(user);
    expect(await repositories.users.findByIdentity(google('111'))).toEqual(user);
    expect(await repositories.users.findByIdentity(google('222'))).toBeNull();
    expect(await repositories.users.findById(UNKNOWN_ID)).toBeNull();
    expect(await repositories.users.findById('x')).toBeNull();
  });

  it('cannot be tricked into matching any identity', async () => {
    await repositories.users.create(ann);
    const anything = google({ $ne: null } as never);
    expect(await repositories.users.findByIdentity(anything)).toBeNull();
  });

  it.each([
    ['identity', { ...ann, email: 'other@example.com' }],
    ['address, written differently', { ...ann, email: 'ANN@example.com', identity: google('2') }],
  ])('refuses a second user with the same %s', async (_, second) => {
    await repositories.users.create(ann);
    await expect(repositories.users.create(second)).rejects.toThrow(DuplicateRecordError);
    expect(await database.models.User.countDocuments()).toBe(1);
  });

  it('creates one user when the same person signs in twice at once', async () => {
    const results = await Promise.allSettled([1, 2, 3].map(() => repositories.users.create(ann)));
    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
  });

  it('keeps several sessions of a user, and revokes only one', async () => {
    const { id: userId } = await repositories.users.create(ann);
    const session = (id: string) =>
      repositories.sessions.create({
        id: id.repeat(24),
        userId,
        refreshTokenHash: id.repeat(64),
        expiresAt: new Date(NOW.getTime() + 1_000),
      });
    const first = await session('a');
    const second = await session('b');

    await repositories.sessions.revoke(first.id, NOW);
    await repositories.sessions.revoke(first.id, new Date());
    await repositories.sessions.revoke(UNKNOWN_ID, NOW);

    expect((await repositories.sessions.findById(first.id))?.revokedAt).toEqual(NOW);
    expect(await repositories.sessions.findById(second.id)).toEqual(second);
  });
});
