import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';

import { CLIENT_ID, fakeGoogle, idToken, otherKeys } from './google-tokens.test-support.js';
import { GoogleVerifier } from './google-verifier.js';

const HOUR = 3_600;
const now = () => Math.floor(Date.now() / 1000);

describe('GoogleVerifier', () => {
  let warn: MockInstance;
  beforeEach(() => {
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  const verify = (token: string) => new GoogleVerifier(fakeGoogle(), CLIENT_ID).verify(token);

  it('reads who it is from a valid token', async () => {
    expect(await verify(idToken())).toEqual({
      identity: { provider: 'google', providerId: '111' },
      email: 'ann@example.com',
      name: 'Ann Novak',
      firstName: 'Ann',
      lastName: 'Novak',
      avatarUrl: 'https://lh3.googleusercontent.com/a/ann',
    });
  });

  it('accepts a person without a name or picture, and shortens a very long name', async () => {
    const anonymous = await verify(idToken({ name: undefined, picture: 'http://example.com/a' }));
    expect(anonymous).toMatchObject({ name: null, avatarUrl: null, firstName: 'Ann' });
    const unnamed = { name: undefined, given_name: ' ', family_name: undefined };
    expect(await verify(idToken(unnamed))).toMatchObject({ firstName: 'ann', lastName: null });
    expect((await verify(idToken({ name: '🦷'.repeat(200) }))).name).toBe('🦷'.repeat(120));
  });

  const [header, payload] = idToken().split('.') as [string, string];
  it.each([
    ['signed by someone else', idToken({}, otherKeys), 'signature'],
    ['changed after signing', changed(), 'signature'],
    ['without a signature', `${header}.${payload}.`, 'signature'],
    ['that claims another algorithm', idToken({}, otherKeys, 'HS256'), 'signature'],
    ['for another client ID', idToken({ aud: 'x.apps.googleusercontent.com' }), 'GOOGLE_CLIENT_ID'],
    ['from another issuer', idToken({ iss: 'https://evil.example' }), 'does not come from Google'],
    ['that has expired', idToken({ iat: now() - 3 * HOUR, exp: now() - 2 * HOUR }), 'has expired'],
    ['from the future', idToken({ iat: now() + HOUR, exp: now() + 2 * HOUR }), 'clock'],
    ['with an unverified address', idToken({ email_verified: false }), 'not verified'],
    ['with "true" as text', idToken({ email_verified: 'true' }), 'not verified'],
    ['without an address', idToken({ email: undefined }), 'not verified'],
    ['without a subject', idToken({ sub: undefined }), 'no Google account'],
    ['with an empty subject', idToken({ sub: '' }), 'no Google account'],
    ['that is no token', 'ann@example.com', 'malformed'],
  ])('refuses a token %s, always in the same way', async (_, token, reason) => {
    await expect(verify(token)).rejects.toMatchObject({
      code: 'GOOGLE_SIGN_IN_FAILED',
      message: 'Signing in with Google did not work.',
    });

    // The log explains it to the developer, without the token or the person.
    const log = warn.mock.calls.flat().join(' ');
    expect(log).toContain(reason);
    for (const secret of [...token.split('.').filter(Boolean), 'ann@example.com', 'Ann Novak']) {
      expect(log).not.toContain(secret);
    }
  });

  it('says so if Google cannot be reached', async () => {
    const google = fakeGoogle();
    google.getFederatedSignonCertsAsync = () => Promise.reject(new Error('offline'));
    await expect(new GoogleVerifier(google, CLIENT_ID).verify(idToken())).rejects.toMatchObject({
      code: 'GOOGLE_UNAVAILABLE',
    });
  });
});

/** A valid token whose content was replaced, keeping the signature. */
function changed(): string {
  const [head, , signature] = idToken().split('.');
  return [head, idToken({ sub: '222' }).split('.')[1], signature].join('.');
}
