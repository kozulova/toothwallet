import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

/** Gives every request an ID, used in logs, in errors and in the X-Request-Id header. */
export function requestId(
  request: IncomingMessage,
  response: ServerResponse,
  next: () => void,
): void {
  const id = randomUUID();
  request.id = id;
  response.setHeader('X-Request-Id', id);
  next();
}
