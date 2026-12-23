import { readFileSync } from 'node:fs';
import { parseEnv as parseDotEnv } from 'node:util';

import { describe, expect, it } from 'vitest';

import { ConfigError, parseEnv } from './load-env.js';
import { apiEnvSchema, mcpEnvSchema } from './schemas.js';

describe('apiEnvSchema', () => {
  it('has a working default for every variable', () => {
    expect(parseEnv(apiEnvSchema, {})).toMatchObject({
      API_HOST: '127.0.0.1',
      API_PORT: 3000,
      ALLOWED_HOSTS: ['localhost:3000', '127.0.0.1:3000', 'localhost:5173'],
    });
  });

  it('matches .env.example', () => {
    const example = parseDotEnv(
      readFileSync(new URL('../../../.env.example', import.meta.url), 'utf8'),
    );

    const names = new Set([...Object.keys(apiEnvSchema.shape), ...Object.keys(mcpEnvSchema.shape)]);
    expect(Object.keys(example).sort()).toEqual([...names].sort());
    expect(parseEnv(apiEnvSchema, example)).toEqual(parseEnv(apiEnvSchema, {}));
    expect(parseEnv(mcpEnvSchema, example)).toEqual(parseEnv(mcpEnvSchema, {}));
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
