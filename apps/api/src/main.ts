import 'reflect-metadata';

import { apiEnvSchema, ConfigError, loadRootEnvFile, parseEnv } from '@toothwallet/config';
import { Logger } from 'nestjs-pino';

import { createApp } from './create-app.js';

async function main(): Promise<void> {
  loadRootEnvFile();
  const env = parseEnv(apiEnvSchema, process.env);
  const app = await createApp(env);
  app.enableShutdownHooks();
  await app.listen(env.API_PORT, env.API_HOST);

  const url = `http://${env.API_HOST}:${env.API_PORT}`;
  app.get(Logger).log(`Toothwallet API: ${url}/api/v1, documentation: ${url}/api/docs`);
}

main().catch((error: unknown) => {
  // The logger may not exist yet, so write directly.
  const message = error instanceof ConfigError ? error.message : error;
  process.stderr.write(`${message instanceof Error ? message.stack : String(message)}\n`);
  process.exit(1);
});
