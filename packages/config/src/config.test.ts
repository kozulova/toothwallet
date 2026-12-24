import { readFileSync } from 'node:fs';
import { parseEnv as parseDotEnv } from 'node:util';

import { describe, expect, it } from 'vitest';

import { ConfigError, parseEnv } from './load-env.js';
import { apiEnvSchema, mcpEnvSchema, storageEnvSchema } from './schemas.js';

const valid = {
  GOOGLE_CLIENT_ID: '123-abc.apps.googleusercontent.com',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
};

describe('apiEnvSchema', () => {
  it('has a working default for everything except signing in', () => {
    expect(parseEnv(apiEnvSchema, valid)).toMatchObject({
      API_HOST: '127.0.0.1',
      API_PORT: 3000,
      ALLOWED_HOSTS: ['localhost:3000', '127.0.0.1:3000', 'localhost:5173'],
    });
  });

  it('matches .env.example', () => {
    const example = parseDotEnv(
      readFileSync(new URL('../../../.env.example', import.meta.url), 'utf8'),
    );

    const names = new Set([apiEnvSchema, mcpEnvSchema].flatMap(({ shape }) => Object.keys(shape)));
    expect(Object.keys(example).sort()).toEqual([...names].sort());
    expect(parseEnv(apiEnvSchema, { ...example, ...valid })).toEqual({
      ...parseEnv(apiEnvSchema, valid),
      NODE_ENV: 'development',
    });
    // Whoever copies the file without filling it in is told what is missing.
    expect(() => parseEnv(apiEnvSchema, example)).toThrow(
      /GOOGLE_CLIENT_ID[\s\S]*JWT_ACCESS_SECRET[\s\S]*JWT_REFRESH_SECRET[\s\S]*\.env/,
    );
    expect(parseEnv(mcpEnvSchema, example)).toEqual(parseEnv(mcpEnvSchema, {}));
  });

  it('asks commands only for what they use', () => {
    expect(parseEnv(storageEnvSchema, {}).ATTACHMENTS_DIR).toMatch(/attachments$/);
  });

  it('NFR-12: refuses to listen beyond this computer', () => {
    expect(() => parseEnv(apiEnvSchema, { API_HOST: '0.0.0.0' })).toThrow(/API_HOST.*loopback/);
  });

  it('names every invalid variable without revealing values', () => {
    const parse = () =>
      parseEnv(apiEnvSchema, { API_PORT: 'abc', MONGODB_URI: 'http://user:secret@host' });

    expect(parse).toThrow(ConfigError);
    expect(parse).toThrow(/MONGODB_URI[\s\S]*API_PORT/);
    expect(parse).not.toThrow(/secret/);
  });
});

describe('signing in', () => {
  it('needs a client ID and two secrets, and has safe defaults for the rest', () => {
    expect(parseEnv(apiEnvSchema, valid)).toMatchObject({
      ...valid,
      JWT_ACCESS_TTL: 15 * 60,
      JWT_REFRESH_TTL: 7 * 24 * 60 * 60,
      NODE_ENV: 'production',
    });
    expect(() => parseEnv(apiEnvSchema, {})).toThrow(
      /GOOGLE_CLIENT_ID: is required[\s\S]*JWT_ACCESS_SECRET: is required[\s\S]*JWT_REFRESH_SECRET/,
    );
  });

  it.each([
    ['GOOGLE_CLIENT_ID', 'my-client'],
    ['GOOGLE_CLIENT_ID', ''],
    ['JWT_ACCESS_SECRET', 'a'.repeat(31)],
    ['JWT_REFRESH_SECRET', valid.JWT_ACCESS_SECRET],
    ['JWT_ACCESS_TTL', '15'],
    ['JWT_ACCESS_TTL', '0m'],
    ['JWT_REFRESH_TTL', '-7d'],
    ['LOCAL_OWNER_EMAIL', 'ann'],
    ['NODE_ENV', 'dev'],
  ])('refuses %s "%s" without showing it', (name, value) => {
    const parse = () => parseEnv(apiEnvSchema, { ...valid, [name]: value });
    expect(parse).toThrow(new RegExp(`${name}: `));
    if (name.endsWith('SECRET')) expect(parse).not.toThrow(new RegExp(value));
  });

  it('treats an empty LOCAL_OWNER_EMAIL as not set', () => {
    expect(parseEnv(apiEnvSchema, { ...valid, LOCAL_OWNER_EMAIL: '' }).LOCAL_OWNER_EMAIL).toBe(
      undefined,
    );
  });
});
