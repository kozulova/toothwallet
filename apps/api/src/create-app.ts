import type { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import type { ApiEnv } from '@toothwallet/config';
import { OAuth2Client } from 'google-auth-library';
import { Logger } from 'nestjs-pino';

import { AppModule } from './app.module.js';
import { localAccess } from './http/local-access.middleware.js';
import { privateResponses } from './http/private-responses.middleware.js';
import { ProblemFilter } from './http/problem.filter.js';
import { requestId } from './http/request-id.middleware.js';
import { SchemaValidationPipe } from './http/schema-validation.pipe.js';
import { setupSwagger } from './swagger.js';

/** Creates the configured application without listening, so tests use the same setup. */
export async function createApp(
  env: ApiEnv,
  google = new OAuth2Client(),
): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.register(env, google), {
    bufferLogs: true,
    abortOnError: false,
  });
  app.useLogger(app.get(Logger));
  app.disable('x-powered-by');

  app.use(requestId);
  app.use(localAccess(env));
  app.use('/api/v1', privateResponses);

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new SchemaValidationPipe());
  app.useGlobalFilters(new ProblemFilter());
  setupSwagger(app);

  return app;
}
