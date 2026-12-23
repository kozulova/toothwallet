import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * Keeps dental data private to the web app: no copy in the browser's cache, no embedding in other
 * websites, and no guessing of file types by the browser.
 */
export function privateResponses(
  _: IncomingMessage,
  response: ServerResponse,
  next: () => void,
): void {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
}
