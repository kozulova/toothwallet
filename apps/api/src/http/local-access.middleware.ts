import type { ApiEnv } from '@toothwallet/config';
import type { NextFunction, Request, Response } from 'express';

import { sendProblem } from './problem.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Any website open in the same browser could try to call this API. This comes before signing in.
 * The Host check stops DNS rebinding. The Origin check stops other sites from sending forms.
 * Tools without an Origin header, such as curl, are allowed.
 */
export function localAccess(env: Pick<ApiEnv, 'ALLOWED_HOSTS' | 'ALLOWED_ORIGINS'>) {
  const hosts = new Set(env.ALLOWED_HOSTS);
  const origins = new Set(env.ALLOWED_ORIGINS);

  return (request: Request, response: Response, next: NextFunction): void => {
    const { host, origin } = request.headers;

    if (!host || !hosts.has(host)) {
      sendProblem(response, 'FORBIDDEN_ORIGIN', 'This Host is not in ALLOWED_HOSTS.');
      return;
    }
    if (!SAFE_METHODS.has(request.method) && origin !== undefined && !origins.has(origin)) {
      sendProblem(response, 'FORBIDDEN_ORIGIN', 'This Origin is not in ALLOWED_ORIGINS.');
      return;
    }
    next();
  };
}
