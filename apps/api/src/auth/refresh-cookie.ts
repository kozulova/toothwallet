import type { ApiEnv } from '@toothwallet/config';
import type { CookieOptions, Request, Response } from 'express';

const NAME = 'toothwallet_refresh';

/** The refresh token in the browser. Scripts cannot read it, and it is sent only to `/auth`. */
export class RefreshCookie {
  private readonly options: CookieOptions;

  constructor(env: Pick<ApiEnv, 'NODE_ENV'>) {
    this.options = {
      httpOnly: true,
      // Never sent with a request that another website starts.
      sameSite: 'strict',
      path: '/api/v1/auth',
      // Safari refuses secure cookies on http://localhost.
      secure: env.NODE_ENV === 'production',
    };
  }

  read(request: Request): string | undefined {
    const prefix = `${NAME}=`;
    return request.headers.cookie
      ?.split(';')
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith(prefix))
      ?.slice(prefix.length);
  }

  set(response: Response, token: string, expires: Date): void {
    response.cookie(NAME, token, { ...this.options, expires });
  }

  /** The browser removes a cookie only if its attributes are the same as when it was set. */
  clear(response: Response): void {
    response.clearCookie(NAME, this.options);
  }
}
