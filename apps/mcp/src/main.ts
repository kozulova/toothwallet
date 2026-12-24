import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServices } from '@toothwallet/application';
import { ConfigError, loadRootEnvFile, mcpEnvSchema, parseEnv } from '@toothwallet/config';
import { Database, OldRecordsError } from '@toothwallet/database';
import { destination, pino } from 'pino';

import { createServer } from './create-server.js';

/** stdout carries the MCP protocol, so everything else must go to stderr. */
const STDERR = 2;

function main(): void {
  loadRootEnvFile();
  const env = parseEnv(mcpEnvSchema, process.env);
  const logger = pino({ level: env.LOG_LEVEL }, destination({ fd: STDERR, sync: true }));

  const database = new Database({
    uri: env.MONGODB_URI,
    onConnected: () => logger.info('Connected to MongoDB'),
    onConnectionError: (error) =>
      logger.warn(
        error instanceof OldRecordsError ? error.message : 'MongoDB is not reachable. Retrying.',
      ),
  });
  database.connect();
  const services = createServices({ database });

  let stopping = false;
  const stop = (): void => {
    if (stopping) return;
    stopping = true;
    logger.info('Toothwallet MCP server stopping');
    handle
      .close()
      .then(() => database.close())
      .catch((error: unknown) => {
        logger.error(error, 'Shutdown failed');
        process.exitCode = 1;
      });
  };

  const handle = serveStdio(() => createServer(services, env, logger));

  // The host ends the session by closing stdin, or by sending a signal.
  process.stdin.once('end', stop);
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  logger.info('Toothwallet MCP server ready');
}

try {
  main();
} catch (error) {
  const message = error instanceof ConfigError ? error.message : error;
  process.stderr.write(`${message instanceof Error ? message.stack : String(message)}\n`);
  process.exitCode = 1;
}
