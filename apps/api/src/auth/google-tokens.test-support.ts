import { createSign, generateKeyPairSync } from 'node:crypto';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { authSessionSchema } from '@toothwallet/shared';
import { OAuth2Client } from 'google-auth-library';
import request from 'supertest';

export const CLIENT_ID = '123-test.apps.googleusercontent.com';

/** The settings that have no default. */
export const AUTH_ENV = {
  GOOGLE_CLIENT_ID: CLIENT_ID,
  JWT_ACCESS_SECRET: 'access-secret-for-tests-only-00000000',
  JWT_REFRESH_SECRET: 'refresh-secret-for-tests-only-0000000',
};

const newKeys = () => generateKeyPairSync('rsa', { modulusLength: 2048 });
const keys = newKeys();
export const otherKeys = newKeys();

/** Google's real library, but trusting a key of these tests instead of Google's. No network. */
export function fakeGoogle(): OAuth2Client {
  const client = new OAuth2Client();
  const certs = { test: keys.publicKey.export({ type: 'spki', format: 'pem' }) as string };
  client.getFederatedSignonCertsAsync = () => Promise.resolve({ certs, format: 'PEM' as never });
  return client;
}

/** An ID token like Google's. `claims` replace the usual ones; undefined removes one. */
export function idToken(claims: object = {}, { privateKey } = keys, alg = 'RS256'): string {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const content = `${encode({ alg, kid: 'test', typ: 'JWT' })}.${encode({
    iss: 'https://accounts.google.com',
    aud: CLIENT_ID,
    sub: '111',
    email: 'ann@example.com',
    email_verified: true,
    name: 'Ann Novak',
    given_name: 'Ann',
    family_name: 'Novak',
    picture: 'https://lh3.googleusercontent.com/a/ann',
    iat: now,
    exp: now + 3_600,
    ...claims,
  })}`;
  return `${content}.${createSign('RSA-SHA256').update(content).sign(privateKey, 'base64url')}`;
}

/** Signs in through the API and returns the value for the Authorization header. */
export async function signIn(app: NestExpressApplication, claims: object = {}): Promise<string> {
  const response = await request(app.getHttpServer())
    .post('/api/v1/auth/google')
    .set({ Host: 'localhost:3000', Origin: 'http://localhost:5173' })
    .send({ idToken: idToken(claims) })
    .expect(200);
  return `Bearer ${authSessionSchema.parse(response.body).accessToken}`;
}
