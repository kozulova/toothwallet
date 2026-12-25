import 'reflect-metadata';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { apiEnvSchema, parseEnv } from '@toothwallet/config';
import { healthReportSchema, problemSchema } from '@toothwallet/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AUTH_ENV } from './auth/google-tokens.test-support.js';
import { createApp } from './create-app.js';

// No database is running at this address. The connected case is covered in packages/database and by
// HealthService, and the API must work without one.
const env = parseEnv(apiEnvSchema, {
  ...AUTH_ENV,
  MONGODB_URI: 'mongodb://127.0.0.1:1/toothwallet',
  LOG_LEVEL: 'silent',
});
const HOST = 'localhost:3000';

describe('REST API', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createApp(env);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('answers 503 on /health while the database is unavailable', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health').set('Host', HOST);

    expect(response.status).toBe(503);
    expect(healthReportSchema.parse(response.body)).toMatchObject({ database: 'down' });
  });

  it('NFR-4: returns the documented error format with the request ID', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/nothing').set('Host', HOST);

    expect(response.status).toBe(404);
    expect(response.type).toBe('application/problem+json');
    const problem = problemSchema.parse(response.body);
    expect(problem.code).toBe('NOT_FOUND');
    expect(problem.requestId).toBe(response.headers['x-request-id']);
  });

  it('rejects an unknown Host', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('Host', 'evil.example');

    expect(response.status).toBe(403);
    expect(problemSchema.parse(response.body).code).toBe('FORBIDDEN_ORIGIN');
  });

  it.each([
    ['https://evil.example', 403],
    ['null', 403],
    ['http://localhost:5173', 404],
  ])('checks the Origin of a request that changes data: %s', async (origin, status) => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/nothing')
      .set({ Host: HOST, Origin: origin });

    expect(response.status).toBe(status);
  });

  it('documents the health endpoint in OpenAPI from the shared schema', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').set('Host', HOST);
    expect(response.headers['x-frame-options']).toBe('SAMEORIGIN');
    const document = JSON.stringify(response.body);

    expect(response.status).toBe(200);
    expect(document).toContain('Toothwallet API');
    expect(document).toContain('/api/v1/health');
    expect(document).toContain('"database"');
  });
});
