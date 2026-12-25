import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { apiEnvSchema, parseEnv } from '@toothwallet/config';
import { Database } from '@toothwallet/database';
import { authSessionSchema, problemSchema, userSchema } from '@toothwallet/shared';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../create-app.js';
import { AUTH_ENV, fakeGoogle, idToken } from './google-tokens.test-support.js';
import { RefreshCookie } from './refresh-cookie.js';

const COOKIE = 'toothwallet_refresh';
const ATTRIBUTES = 'Path=/api/v1/auth; Expires=<date>; HttpOnly; SameSite=Strict';

describe('authentication', () => {
  let replicaSet: MongoMemoryReplSet;
  let app: NestExpressApplication;
  let database: Database;
  // Another address for each test, because the limits per minute would count all tests together.
  let address: string;
  let tests = 0;
  let currentSession = '';
  const sessionId = () => currentSession;
  const google = fakeGoogle();

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const env = parseEnv(apiEnvSchema, {
      ...AUTH_ENV,
      MONGODB_URI: replicaSet.getUri('toothwallet-test'),
      LOG_LEVEL: 'silent',
      NODE_ENV: 'test',
    });
    database = new Database({ uri: env.MONGODB_URI });
    await database.open();
    await database.syncIndexes();
    app = await createApp(env, google);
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
    await database.models.User.deleteMany({});
    await database.models.Session.deleteMany({});
    await database.models.Family.deleteMany({});
    await database.models.FamilyMember.deleteMany({});
    address = `10.0.0.${++tests}`;
  });
  afterEach(() => vi.restoreAllMocks());

  const send = (body: object, origin = 'http://localhost:5173') =>
    request(app.getHttpServer())
      .post('/api/v1/auth/google')
      .set({ Host: 'localhost:3000', Origin: origin, 'X-Forwarded-For': address })
      .send(body);

  async function signIn(claims: object = {}) {
    const response = await send({ idToken: idToken(claims) });
    expect(response.status, response.text).toBe(200);
    return authSessionSchema.strict().parse(response.body).user;
  }
  async function problem(body: object, status: number) {
    const response = await send(body);
    expect(response.status, response.text).toBe(status);
    return problemSchema.parse(response.body);
  }
  const users = () => database.models.User.countDocuments();

  it('creates a user the first time and finds it again', async () => {
    const first = await signIn();
    expect(first).toMatchObject({
      email: 'ann@example.com',
      name: 'Ann Novak',
      avatarUrl: 'https://lh3.googleusercontent.com/a/ann',
    });
    expect(await signIn()).toEqual(first);
    expect(await users()).toBe(1);
  });

  it('stores what Google said, but not the token', async () => {
    const token = idToken();
    await send({ idToken: token });
    const stored = JSON.stringify(await database.models.User.findOne().lean());
    expect(stored).toContain('"providerId":"111"');
    for (const part of token.split('.')) expect(stored).not.toContain(part);
  });

  it('knows the person by the Google account when name and address change', async () => {
    const { id } = await signIn();
    expect(await signIn({ email: 'ann.lee@example.com', name: 'Ann Lee' })).toMatchObject({
      id,
      email: 'ann.lee@example.com',
      name: 'Ann Lee',
    });
    expect(await users()).toBe(1);
  });

  it('never gives access through an email address alone', async () => {
    const { id } = await signIn();
    const stranger = { idToken: idToken({ sub: '222', email: 'ANN@example.com' }) };

    const { code, detail } = await problem(stranger, 409);
    expect(code).toBe('ACCOUNT_CONFLICT');
    expect(detail).not.toMatch(/exist|email|address/i);
    expect(await users()).toBe(1);
    expect((await signIn()).id).toBe(id);
  });

  it('keeps the old address if someone else has the new one', async () => {
    await signIn();
    await signIn({ sub: '222', email: 'ben@example.com', name: 'Ben' });
    expect(await signIn({ sub: '222', name: 'Benjamin' })).toMatchObject({
      email: 'ben@example.com',
      name: 'Benjamin',
    });
  });

  it('creates one user when the same person signs in several times at once', async () => {
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => signIn()));
    expect(new Set(results.map(({ id }) => id)).size).toBe(1);
    expect(await users()).toBe(1);
  });

  it('refuses a deactivated user exactly like a wrong token', async () => {
    await signIn();
    await database.models.User.updateOne({}, { $set: { isActive: false } });

    const inactive = await problem({ idToken: idToken() }, 401);
    const wrong = await problem({ idToken: 'x' }, 401);
    expect({ ...inactive, requestId: '' }).toEqual({ ...wrong, requestId: '' });
  });

  it.each([
    ['no token', {}, 'idToken'],
    ['an empty token', { idToken: '' }, 'idToken'],
    ['a number', { idToken: 1 }, 'idToken'],
    ['an enormous token', { idToken: 'x'.repeat(8_193) }, 'idToken'],
    ['details from the browser', { idToken: idToken(), email: 'boss@example.com' }, 'email'],
  ])('refuses %s', async (_, body, path) => {
    const { code, errors } = await problem(body, 400);
    expect(code).toBe('VALIDATION_ERROR');
    expect(errors?.map((error) => error.path)).toEqual([path]);
    expect(await users()).toBe(0);
  });

  it('refuses another website', async () => {
    expect((await send({ idToken: idToken() }, 'https://evil.example')).status).toBe(403);
  });

  /** What a browser keeps after signing in. */
  async function newSession(claims: object = {}) {
    const response = await send({ idToken: idToken(claims) });
    expect(response.status, response.text).toBe(200);
    return { cookie: cookieOf(response), ...authSessionSchema.parse(response.body) };
  }
  const post = (path: string, cookie?: string, headers: object = {}) =>
    request(app.getHttpServer())
      .post(`/api/v1/auth/${path}`)
      .set({
        Host: 'localhost:3000',
        Origin: 'http://localhost:5173',
        'X-Forwarded-For': address,
        ...(cookie && { Cookie: `other=1; ${cookie}` }),
        ...headers,
      });
  const me = (authorization?: string) =>
    request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set({ Host: 'localhost:3000', ...(authorization && { Authorization: authorization }) });
  const session = () => database.models.Session.findOne().orFail();
  const letTimePass = () =>
    database.models.Session.updateMany({}, { $set: { rotatedAt: new Date(Date.now() - 11_000) } });

  describe('session', () => {
    it('gives the access token as JSON and the refresh token only as a protected cookie', async () => {
      const response = await send({ idToken: idToken() });
      const [cookie] = setCookie(response);
      const refreshToken = cookieOf(response).split('=')[1]!;

      expect(cookie).toBe(`${COOKIE}=<token>; ${ATTRIBUTES}`);
      expect(response.text).not.toContain(refreshToken);
      expect(response.headers['cache-control']).toBe('no-store');
    });

    it('marks the cookie as secure in production', () => {
      const headers: string[] = [];
      const response = {
        cookie: (_: string, __: string, options: object) => headers.push(JSON.stringify(options)),
      };
      new RefreshCookie({ NODE_ENV: 'production' }).set(response as never, 'x', new Date());
      expect(headers[0]).toContain('"secure":true');
    });

    it('stores only a hash of the refresh token', async () => {
      const { cookie, user } = await newSession();
      const stored = await session();
      expect(stored.userId.toHexString()).toBe(user.id);
      expect(stored.refreshTokenHash).toMatch(/^[0-9a-f]{64}$/);
      expect(JSON.stringify(stored)).not.toContain(cookie.split('=')[1]);
      // Seven days, give or take the duration of the test.
      expect((stored.expiresAt.getTime() - Date.now()) / 86_400_000).toBeCloseTo(7, 2);
    });

    it('allows several browsers, and ends the old session when signing in again', async () => {
      const laptop = await newSession();
      const phone = await newSession();
      expect((await post('refresh', laptop.cookie)).status).toBe(200);

      await request(app.getHttpServer())
        .post('/api/v1/auth/google')
        .set({ Host: 'localhost:3000', Origin: 'http://localhost:5173', Cookie: phone.cookie })
        .send({ idToken: idToken() })
        .expect(200);
      expect((await post('refresh', phone.cookie)).status).toBe(401);
      expect(await database.models.Session.countDocuments({ revokedAt: null })).toBe(2);
    });
  });

  describe('GET /auth/me', () => {
    it('returns the signed-in user', async () => {
      const { accessToken, user } = await newSession();
      const response = await me(`Bearer ${accessToken}`);
      expect(response.status).toBe(200);
      expect(userSchema.strict().parse(response.body)).toEqual(user);
    });

    it('refuses everything else in the same way', async () => {
      const { accessToken, cookie } = await newSession();
      for (const header of [
        undefined,
        'Bearer',
        'Bearer x',
        accessToken,
        `Basic ${accessToken}`,
        `Bearer ${cookie.split('=')[1]}`,
      ]) {
        const response = await me(header);
        expect(response.status, header).toBe(401);
        expect(problemSchema.parse(response.body).code).toBe('UNAUTHENTICATED');
      }
    });

    it('refuses a deactivated user, although the token is still valid', async () => {
      const { accessToken } = await newSession();
      await database.models.User.updateOne({}, { $set: { isActive: false } });
      expect((await me(`Bearer ${accessToken}`)).status).toBe(401);
    });

    it('refuses a deactivated user at the records too, and lets them in again afterwards', async () => {
      const { accessToken } = await newSession();
      const clinics = () =>
        request(app.getHttpServer())
          .get('/api/v1/clinics')
          .set({ Host: 'localhost:3000', Authorization: `Bearer ${accessToken}` });

      await database.models.User.updateOne({}, { $set: { isActive: false } });
      await clinics().expect(401);
      await database.models.User.updateOne({}, { $set: { isActive: true } });
      await clinics().expect(200);
    });
  });

  describe('POST /auth/refresh', () => {
    it('gives new tokens for the same session and moves its end', async () => {
      const first = await newSession();
      await database.models.Session.updateOne(
        {},
        { $set: { expiresAt: new Date(Date.now() + 60_000) } },
      );
      const response = await post('refresh', first.cookie);

      expect(response.status).toBe(200);
      const next = authSessionSchema.strict().parse(response.body);
      expect(next.user).toEqual(first.user);
      expect(next.accessToken).not.toBe(first.accessToken);
      expect(cookieOf(response)).not.toBe(first.cookie);
      expect((await me(`Bearer ${next.accessToken}`)).status).toBe(200);

      const stored = await session();
      expect(stored.expiresAt.getTime()).toBeGreaterThan(Date.now() + 6 * 86_400_000);
      expect(await database.models.Session.countDocuments()).toBe(1);
      expect((await post('refresh', cookieOf(response))).status).toBe(200);
    });

    it('lets one of several simultaneous requests win, without ending the session', async () => {
      const { cookie } = await newSession();
      const responses = await Promise.all([1, 2, 3, 4, 5].map(() => post('refresh', cookie)));

      const statuses = responses.map(({ status }) => status).sort();
      expect(statuses).toEqual([200, 409, 409, 409, 409]);
      const loser = responses.find(({ status }) => status === 409)!;
      expect(problemSchema.parse(loser.body).code).toBe('REFRESH_CONFLICT');
      // It must not delete the cookie that the winner has just received.
      expect(setCookie(loser)).toEqual([]);

      const winner = responses.find(({ status }) => status === 200)!;
      expect((await post('refresh', cookieOf(winner))).status).toBe(200);
    });

    it.each([
      ['the last token after a while', 1],
      ['an even older token at once', 2],
    ])('ends the session when %s is used again', async (_, rotations) => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const stolen = await newSession();
      let { cookie } = stolen;
      for (let i = 0; i < rotations; i++) cookie = cookieOf(await post('refresh', cookie));
      if (rotations === 1) await letTimePass();

      const response = await post('refresh', stolen.cookie);
      expect(response.status).toBe(401);
      expect(setCookie(response)[0]).toMatch(/^toothwallet_refresh=;/);
      expect((await session()).revokedAt).not.toBeNull();
      expect(warn.mock.calls.flat().join()).toMatch(/^Ended session [0-9a-f]{24}: an old/);

      // Nobody knows who the thief is, so the newest token stops working too.
      expect((await post('refresh', cookie)).status).toBe(401);
    });

    it.each<[string, () => Promise<unknown>]>([
      ['revoked', () => database.repositories.sessions.revoke(sessionId(), new Date())],
      [
        'expired',
        () =>
          database.models.Session.updateOne({}, { $set: { expiresAt: new Date(Date.now() - 1) } }),
      ],
      ['deleted', () => database.models.Session.deleteMany({})],
      [
        'of a deactivated user',
        () => database.models.User.updateOne({}, { $set: { isActive: false } }),
      ],
      ['of a deleted user', () => database.models.User.deleteMany({})],
      [
        'of another user',
        () =>
          database.models.Session.collection.updateOne(
            {},
            { $set: { userId: new database.models.User.base.Types.ObjectId() } },
          ),
      ],
    ])('refuses a session that is %s, and removes the cookie', async (_, change) => {
      const { cookie } = await newSession();
      currentSession = (await session())._id.toHexString();
      await change();

      const response = await post('refresh', cookie);
      expect(response.status).toBe(401);
      expect(setCookie(response)[0]).toMatch(/^toothwallet_refresh=;/);
    });

    it('refuses a missing cookie, a wrong one, and an access token as cookie', async () => {
      const { accessToken } = await newSession();
      for (const cookie of [undefined, `${COOKIE}=`, `${COOKIE}=x`, `${COOKIE}=${accessToken}`]) {
        expect((await post('refresh', cookie)).status, cookie).toBe(401);
      }
    });
  });

  describe('POST /auth/logout', () => {
    it('ends the session and removes the cookie with the same attributes', async () => {
      const { cookie } = await newSession();
      const response = await post('logout', cookie);

      expect(response.status).toBe(204);
      expect(setCookie(response)).toEqual([`${COOKIE}=; ${ATTRIBUTES}`]);
      expect((await session()).revokedAt).not.toBeNull();
      expect((await post('refresh', cookie)).status).toBe(401);
    });

    it('does not end other sessions, and works without one', async () => {
      const laptop = await newSession();
      const phone = await newSession();
      await post('logout', laptop.cookie).expect(204);
      await post('logout', laptop.cookie).expect(204);
      await post('logout').expect(204);
      await post('refresh', phone.cookie).expect(200);
    });
  });

  describe('protection', () => {
    it.each(['google', 'refresh', 'logout'])('%s needs an allowed Origin', async (path) => {
      const { cookie } = await newSession();
      for (const Origin of ['https://evil.example', 'null', '']) {
        expect((await post(path, cookie, { Origin })).status, Origin).toBe(403);
      }
      const without = await request(app.getHttpServer())
        .post(`/api/v1/auth/${path}`)
        .set({ Host: 'localhost:3000', Cookie: cookie });
      expect(problemSchema.parse(without.body).code).toBe('FORBIDDEN_ORIGIN');
      expect((await session()).revokedAt).toBeNull();
    });

    it('sends no CORS headers, so no other website can read an answer', async () => {
      const { accessToken } = await newSession();
      const response = await me(`Bearer ${accessToken}`).set('Origin', 'https://evil.example');
      const names = Object.keys(response.headers);
      expect(names.filter((name) => name.startsWith('access-control'))).toEqual([]);
    });

    it.each([
      ['google', 10],
      ['refresh', 30],
    ])('limits %s to %i requests a minute', async (path, limit) => {
      const statuses = [];
      for (let i = 0; i <= limit; i++) statuses.push((await post(path)).status);
      expect(statuses.slice(0, limit)).not.toContain(429);
      const blocked = await post(path);
      expect(problemSchema.parse(blocked.body).code).toBe('TOO_MANY_REQUESTS');
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
      expect(statuses.at(-1)).toBe(429);
    });
  });

  it('tells apart when Google or MongoDB does not answer', async () => {
    vi.spyOn(google, 'getFederatedSignonCertsAsync').mockRejectedValueOnce(new Error('offline'));
    expect((await problem({ idToken: idToken() }, 503)).code).toBe('GOOGLE_UNAVAILABLE');

    const { cookie } = await newSession();
    await replicaSet.stop();
    // The browser keeps its cookie, so the user is still signed in when MongoDB is back.
    const refresh = await post('refresh', cookie);
    expect(refresh.status).toBe(500);
    expect(setCookie(refresh)).toEqual([]);

    const { code, detail } = await problem({ idToken: idToken() }, 500);
    expect(code).toBe('INTERNAL_ERROR');
    expect(detail).not.toContain('Mongo');
  });
});

const setCookie = ({ headers }: { headers: object }): string[] =>
  ((headers as { 'set-cookie'?: string[] })['set-cookie'] ?? []).map((cookie) =>
    cookie.replace(/^(\w+)=[^;]+/, '$1=<token>').replace(/Expires=[^;]+/, 'Expires=<date>'),
  );

const cookieOf = ({ headers }: { headers: object }): string =>
  (headers as { 'set-cookie': [string] })['set-cookie'][0].split(';')[0]!;
