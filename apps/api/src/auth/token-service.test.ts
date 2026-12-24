import { JwtService } from '@nestjs/jwt';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AUTH_ENV } from './google-tokens.test-support.js';
import { TokenService } from './token-service.js';

const { JWT_ACCESS_SECRET, JWT_REFRESH_SECRET } = AUTH_ENV;
const tokens = new TokenService({ ...AUTH_ENV, JWT_ACCESS_TTL: 900, JWT_REFRESH_TTL: 604_800 });
const owner = { userId: 'a'.repeat(24), sessionId: 'b'.repeat(24) };

const jwt = new JwtService();
const claims = { sub: owner.userId, sid: owner.sessionId, typ: 'access' };
const usual = {
  secret: JWT_ACCESS_SECRET,
  algorithm: 'HS256',
  issuer: 'toothwallet',
  audience: 'toothwallet-api',
  expiresIn: 60,
} as const;
const unsigned = [
  { alg: 'none', typ: 'JWT' },
  { ...claims, exp: 9_999_999_999 },
]
  .map((part) => Buffer.from(JSON.stringify(part)).toString('base64url'))
  .join('.');

describe('TokenService', () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    ['access', 15 * 60],
    ['refresh', 7 * 24 * 60 * 60],
  ] as const)('signs %s tokens that say who, what and for how long', async (typ, seconds) => {
    const { token, expiresAt } = await tokens.sign(typ, owner);
    const content = jwt.decode<Record<string, unknown>>(token);

    expect(content).toEqual({
      sub: owner.userId,
      sid: owner.sessionId,
      typ,
      jti: expect.stringMatching(/^[0-9a-f-]{36}$/) as string,
      iss: 'toothwallet',
      aud: 'toothwallet-api',
      iat: expect.any(Number) as number,
      exp: expiresAt.getTime() / 1000,
    });
    expect(Number(content.exp) - Number(content.iat)).toBe(seconds);
    expect(await tokens.verify(typ, token)).toEqual(owner);
  });

  it('never signs the same token twice', async () => {
    const [first, second] = await Promise.all([
      tokens.sign('refresh', owner),
      tokens.sign('refresh', owner),
    ]);
    expect(first.token).not.toBe(second.token);
  });

  it('refuses a token once it has expired', async () => {
    const { token } = await tokens.sign('access', owner);
    vi.useFakeTimers({ now: Date.now() + 899_000 });
    await expect(tokens.verify('access', token)).resolves.toEqual(owner);
    vi.setSystemTime(Date.now() + 2_000);
    await expect(tokens.verify('access', token)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('never accepts one type as the other', async () => {
    const access = await tokens.sign('access', owner);
    const refresh = await tokens.sign('refresh', owner);
    await expect(tokens.verify('refresh', access.token)).rejects.toThrow();
    await expect(tokens.verify('access', refresh.token)).rejects.toThrow();
  });

  it.each<[string, () => string]>([
    ['nothing', () => ''],
    ['no JWT', () => 'x.y.z'],
    ['no signature', () => `${unsigned}.`],
    ['another secret', () => jwt.sign(claims, { ...usual, secret: JWT_REFRESH_SECRET })],
    ['another algorithm', () => jwt.sign(claims, { ...usual, algorithm: 'HS512' })],
    ['another issuer', () => jwt.sign(claims, { ...usual, issuer: 'someone' })],
    ['another audience', () => jwt.sign(claims, { ...usual, audience: 'someone' })],
    // Signed with the right secret, so only the claim gives it away.
    ['the wrong typ', () => jwt.sign({ ...claims, typ: 'refresh' }, usual)],
    ['no typ', () => jwt.sign({ ...claims, typ: undefined }, usual)],
    ['no session', () => jwt.sign({ ...claims, sid: undefined }, usual)],
    ['a user ID that is no ID', () => jwt.sign({ ...claims, sub: '$ne' }, usual)],
    [
      'no expiry',
      () => {
        const { secret, algorithm, issuer, audience } = usual;
        return jwt.sign(claims, { secret, algorithm, issuer, audience });
      },
    ],
  ])('refuses a token with %s, always with the same error', async (_, token) => {
    await expect(tokens.verify('access', token())).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
      message: 'Sign in to continue.',
    });
  });

  it('accepts the token that the cases above are made from', async () => {
    expect(await tokens.verify('access', jwt.sign(claims, usual))).toEqual(owner);
  });
});
