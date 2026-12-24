import 'reflect-metadata';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { apiEnvSchema, parseEnv } from '@toothwallet/config';
import { Database } from '@toothwallet/database';
import {
  authSessionSchema,
  familyMemberListSchema,
  familyMemberSchema,
  familySchema,
  problemSchema,
} from '@toothwallet/shared';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as z from 'zod';

import { AUTH_ENV, fakeGoogle, idToken } from '../auth/google-tokens.test-support.js';
import { createApp } from '../create-app.js';

const LOCAL_OWNER_ID = '000000000000000000000001';
const UNKNOWN_ID = 'f'.repeat(24);
const ANN = {};
const BEN = {
  sub: '222',
  email: 'ben@example.com',
  name: 'Ben Smith',
  given_name: 'Ben',
  family_name: 'Smith',
};

type Method = 'get' | 'post' | 'patch' | 'delete';

describe('families', () => {
  let replicaSet: MongoMemoryReplSet;
  let app: NestExpressApplication;
  let database: Database;
  // Another address for each test, because of the limits per minute.
  let address: string;
  let tests = 0;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const env = parseEnv(apiEnvSchema, {
      ...AUTH_ENV,
      MONGODB_URI: replicaSet.getUri('toothwallet-test'),
      LOG_LEVEL: 'silent',
      LOCAL_OWNER_EMAIL: 'Owner@Example.com',
      LOCAL_OWNER_ID,
    });
    database = new Database({ uri: env.MONGODB_URI });
    await database.open();
    await database.syncIndexes();
    app = await createApp(env, fakeGoogle());
    app.set('trust proxy', true);
    await app.init();
    await vi.waitFor(async () => {
      const health = await request(app.getHttpServer())
        .get('/api/v1/health')
        .set('Host', 'localhost:3000');
      expect(health.status).toBe(200);
    }, 10_000);
  });
  afterAll(async () => {
    await app?.close();
    await database?.close();
    await replicaSet?.stop();
  });
  beforeEach(async () => {
    const { User, Session, Family, FamilyMember } = database.models;
    await User.deleteMany({});
    await Session.deleteMany({});
    await Family.deleteMany({});
    await FamilyMember.deleteMany({});
    address = `10.0.1.${++tests}`;
  });
  afterEach(() => vi.restoreAllMocks());

  const agent = () => request(app.getHttpServer());
  const postIdToken = (claims: object) =>
    request(app.getHttpServer())
      .post('/api/v1/auth/google')
      .set({
        Host: 'localhost:3000',
        Origin: 'http://localhost:5173',
        'X-Forwarded-For': address,
      })
      .send({ idToken: idToken(claims) });

  /** Signs in and returns what that person can do. */
  async function signIn(claims: object) {
    const response = await postIdToken(claims);
    expect(response.status, response.text).toBe(200);
    const { accessToken, user } = authSessionSchema.parse(response.body);

    const call = (method: Method, path = '', body?: object) => {
      const http = agent();
      return http[method](`/api/v1/families/me${path}`)
        .set({ Host: 'localhost:3000', Authorization: `Bearer ${accessToken}` })
        .send(body);
    };
    const ok = async <T extends z.ZodType>(
      schema: T,
      method: Method,
      path?: string,
      body?: object,
    ): Promise<z.infer<T>> => {
      const answer = await call(method, path, body);
      expect(answer.status, answer.text).toBeLessThan(300);
      return schema.parse(answer.body);
    };
    const add = (fields: object = {}) =>
      ok(familyMemberSchema.strict(), 'post', '/members', {
        firstName: 'Tom',
        relationship: 'child',
        ...fields,
      });
    const family = () => ok(familySchema.strict(), 'get');
    const names = async (query = '') =>
      (await ok(familyMemberListSchema, 'get', `/members${query}`)).items.map(
        ({ firstName }) => firstName,
      );
    return { user, call, ok, add, family, names };
  }

  const counts = async () => ({
    users: await database.models.User.countDocuments(),
    families: await database.models.Family.countDocuments(),
    members: await database.models.FamilyMember.countDocuments(),
  });
  const ONE_OF_EACH = { users: 1, families: 1, members: 1 };

  describe('FAM-3: signing in', () => {
    it('creates the family and the own profile', async () => {
      const ann = await signIn(ANN);
      expect(await ann.family()).toEqual({
        id: expect.any(String) as string,
        name: 'Novak',
        members: [
          {
            id: expect.any(String) as string,
            firstName: 'Ann',
            lastName: 'Novak',
            relationship: 'self',
            dateOfBirth: null,
            archivedAt: null,
          },
        ],
      });
      await signIn(ANN);
      expect(await counts()).toEqual(ONE_OF_EACH);
    });

    it('creates one of each when the same person signs in several times at once', async () => {
      const responses = await Promise.all([1, 2, 3, 4, 5].map(() => postIdToken(ANN)));
      expect(responses.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200]);
      expect(await counts()).toEqual(ONE_OF_EACH);
    });

    it.each(['Family', 'FamilyMember'] as const)('adds a missing %s, once', async (missing) => {
      const { user } = await signIn(ANN);
      await database.models[missing].collection.deleteMany({});

      await Promise.all([1, 2, 3].map(() => postIdToken(ANN).expect(200)));
      const families = await database.models.Family.find();
      expect(families.map(({ ownerUserId }) => ownerUserId.toHexString())).toEqual([user.id]);
      const members = await database.models.FamilyMember.find({ familyId: families[0]!._id });
      expect(members.map(({ relationship }) => relationship)).toEqual(['self']);
    });

    it('saves nothing at all if one part fails', async () => {
      vi.spyOn(app.get(Database).repositories.familyMembers, 'create').mockRejectedValueOnce(
        new Error('disk full'),
      );
      expect((await postIdToken(ANN)).status).toBe(500);
      expect(await counts()).toEqual({ users: 0, families: 0, members: 0 });

      await signIn(ANN);
      expect(await counts()).toEqual(ONE_OF_EACH);
    });

    it('does not change names that the owner has edited', async () => {
      const ann = await signIn(ANN);
      const [self] = (await ann.family()).members;
      await ann.ok(familySchema, 'patch', '', { name: 'Our family' });
      await ann.ok(familyMemberSchema, 'patch', `/members/${self!.id}`, { firstName: 'Annie' });

      const again = await (await signIn({ name: 'Ann Lee', family_name: 'Lee' })).family();
      expect(again).toMatchObject({ name: 'Our family', members: [{ firstName: 'Annie' }] });
    });
  });

  describe('FAM-17: records from before signing in existed', () => {
    const OWNER = { sub: '999', email: 'owner@example.com' };

    it('belong to the family of LOCAL_OWNER_EMAIL', async () => {
      expect((await (await signIn(ANN)).family()).id).not.toBe(LOCAL_OWNER_ID);
      expect((await (await signIn(OWNER)).family()).id).toBe(LOCAL_OWNER_ID);
    });

    it('do not move to someone who gets that address later', async () => {
      await signIn(OWNER);
      // The owner changes the address at Google, and a stranger registers the old one.
      await signIn({ ...OWNER, email: 'new@example.com' });
      const stranger = await signIn({ sub: '666', email: 'owner@example.com' });
      expect((await stranger.family()).id).not.toBe(LOCAL_OWNER_ID);
    });
  });

  describe('members', () => {
    it('FAM-4: adds a spouse, a child and someone else, the owner first', async () => {
      const ann = await signIn(ANN);
      const spouse = await ann.add({ firstName: ' Ben ', lastName: '', relationship: 'spouse' });
      expect(spouse).toMatchObject({ firstName: 'Ben', lastName: null, dateOfBirth: null });
      const child = await ann.add({ dateOfBirth: '2019-05-04' });
      expect(child.dateOfBirth).toBe('2019-05-04');
      await ann.add({ firstName: 'Eva', relationship: 'other' });

      expect(await ann.names()).toEqual(['Ann', 'Ben', 'Tom', 'Eva']);
      expect((await ann.family()).members).toHaveLength(4);
      expect(await ann.ok(familyMemberSchema, 'get', `/members/${child.id}`)).toEqual(child);
    });

    it.each<[string, object, string]>([
      ['no first name', { firstName: undefined }, 'firstName'],
      ['an empty first name', { firstName: '  ' }, 'firstName'],
      ['a very long name', { firstName: 'x'.repeat(121) }, 'firstName'],
      ['no relationship', { relationship: undefined }, 'relationship'],
      ['the relationship self', { relationship: 'self' }, 'relationship'],
      ['an unknown relationship', { relationship: 'cousin' }, 'relationship'],
      ['an impossible date of birth', { dateOfBirth: '2020-02-30' }, 'dateOfBirth'],
      ['a future date of birth', { dateOfBirth: '2999-01-01' }, 'dateOfBirth'],
      ['a family ID', { familyId: UNKNOWN_ID }, 'familyId'],
      ['an archive date', { archivedAt: null }, 'archivedAt'],
      ['an email address', { email: 'tom@example.com' }, 'email'],
    ])('refuses a member with %s', async (_, fields, path) => {
      const ann = await signIn(ANN);
      const body = { firstName: 'Tom', relationship: 'child', ...fields };
      const response = await ann.call('post', '/members', body);
      expect(response.status).toBe(400);
      expect(problemSchema.parse(response.body).errors?.map((error) => error.path)).toEqual([path]);
      expect(await ann.names()).toEqual(['Ann']);
    });

    it('FAM-5: edits members, but never the relationship of the own profile', async () => {
      const ann = await signIn(ANN);
      const tom = await ann.add({ dateOfBirth: '2019-05-04' });
      const changes = { relationship: 'other', dateOfBirth: null };
      expect(await ann.ok(familyMemberSchema, 'patch', `/members/${tom.id}`, changes)).toEqual({
        ...tom,
        ...changes,
      });

      const self = `/members/${(await ann.family()).members[0]!.id}`;
      await ann.ok(familyMemberSchema, 'patch', self, { dateOfBirth: '1985-01-01' });
      const refused = await ann.call('patch', self, { firstName: 'X', relationship: 'spouse' });
      expect(refused.status).toBe(400);
      expect(await ann.ok(familyMemberSchema, 'get', self)).toMatchObject({
        firstName: 'Ann',
        relationship: 'self',
        dateOfBirth: '1985-01-01',
      });
    });

    it('FAM-6, 8, 9: archives without deleting, hides, and restores', async () => {
      const ann = await signIn(ANN);
      const tom = await ann.add();
      const path = `/members/${tom.id}`;
      expect((await ann.call('delete', path)).status).toBe(204);

      expect(await ann.names()).toEqual(['Ann']);
      expect((await ann.family()).members).toHaveLength(1);
      for (const method of ['get', 'patch', 'delete'] as const) {
        expect((await ann.call(method, path, {})).status, method).toBe(404);
      }
      expect(await database.models.FamilyMember.countDocuments()).toBe(2);
      expect(await ann.names('?archived=true')).toEqual(['Tom']);

      expect(await ann.ok(familyMemberSchema, 'post', `${path}/restore`)).toEqual(tom);
      expect(await ann.names()).toEqual(['Ann', 'Tom']);
      expect((await ann.call('post', `${path}/restore`)).status).toBe(404);
    });

    it('FAM-7: never archives the own profile', async () => {
      const ann = await signIn(ANN);
      const response = await ann.call('delete', `/members/${(await ann.family()).members[0]!.id}`);
      expect(response.status).toBe(409);
      expect(problemSchema.parse(response.body).code).toBe('OWNER_NOT_ARCHIVABLE');
      expect(await ann.names()).toEqual(['Ann']);
    });
  });

  describe('FAM-15: isolation', () => {
    const MEMBER_CALLS: [Method, string, object?][] = [
      ['get', ''],
      ['patch', '', { firstName: 'Hacked' }],
      ['delete', ''],
      ['post', '/restore'],
    ];

    it('shows everyone only their own family', async () => {
      const ann = await signIn(ANN);
      const ben = await signIn(BEN);
      await ann.add();

      expect((await ben.family()).name).toBe('Smith');
      expect(await ben.names()).toEqual(['Ben']);
      await ben.ok(familySchema, 'patch', '', { name: 'Smiths' });
      expect((await ann.family()).name).toBe('Novak');
    });

    it("answers another family's member exactly like an unknown one", async () => {
      const ann = await signIn(ANN);
      const ben = await signIn(BEN);
      const active = await ann.add();
      const archived = await ann.add({ firstName: 'Eva' });
      await ann.call('delete', `/members/${archived.id}`);
      const self = (await ann.family()).members[0]!;
      const before = await database.models.FamilyMember.find().sort({ _id: 1 }).lean();

      const answer = async (id: string, [method, suffix, body]: (typeof MEMBER_CALLS)[number]) => {
        const response = await ben.call(method, `/members/${id}${suffix}`, body);
        return { ...problemSchema.parse(response.body), requestId: '' };
      };
      for (const call of MEMBER_CALLS) {
        const unknown = await answer(UNKNOWN_ID, call);
        expect(unknown.code).toBe('NOT_FOUND');
        for (const id of [active.id, archived.id, self.id, 'not-an-id']) {
          expect(await answer(id, call), `${call[0]} ${call[1]}`).toEqual(unknown);
        }
      }
      expect(await database.models.FamilyMember.find().sort({ _id: 1 }).lean()).toEqual(before);
    });

    it('never takes a family ID from the client', async () => {
      const annsFamily = (await (await signIn(ANN)).family()).id;
      const ben = await signIn(BEN);
      const body = { familyId: annsFamily };

      expect((await ben.call('patch', '', { name: 'X', ...body })).status).toBe(400);
      expect((await ben.call('get', `/members?familyId=${annsFamily}`)).status).toBe(400);
      expect((await ben.ok(familySchema, 'get', `?familyId=${annsFamily}`)).name).toBe('Smith');
    });

    it('needs a valid access token everywhere', async () => {
      const paths: [Method, string][] = [
        ['get', ''],
        ['patch', ''],
        ['get', '/members'],
        ['post', '/members'],
        ...MEMBER_CALLS.map(([method, suffix]): [Method, string] => [
          method,
          `/members/${UNKNOWN_ID}${suffix}`,
        ]),
      ];
      for (const [method, path] of paths) {
        for (const authorization of ['', 'Bearer x']) {
          const http = agent();
          const response = await http[method](`/api/v1/families/me${path}`).set({
            Host: 'localhost:3000',
            Authorization: authorization,
          });
          expect(response.status, `${method} ${path}`).toBe(401);
        }
      }
    });
  });
});
