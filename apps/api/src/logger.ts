import type { IncomingMessage, ServerResponse } from 'node:http';

import type { DynamicModule } from '@nestjs/common';
import type { ApiEnv } from '@toothwallet/config';
import { LoggerModule } from 'nestjs-pino';

/**
 * JSON logs, one line per request. Query strings, headers and bodies are left out because they can
 * contain names, notes and amounts (NFR-5).
 */
export function loggerModule(level: ApiEnv['LOG_LEVEL']): DynamicModule {
  return LoggerModule.forRoot({
    pinoHttp: {
      level,
      genReqId: (request: IncomingMessage) => request.id,
      // The web app polls this every few seconds.
      autoLogging: { ignore: (request) => request.url === '/api/v1/health' },
      serializers: {
        req: (request: { id: unknown; method: string; url: string }) => ({
          id: request.id,
          method: request.method,
          path: request.url.split('?')[0],
        }),
        res: (response: ServerResponse) => ({ statusCode: response.statusCode }),
      },
    },
  });
}
