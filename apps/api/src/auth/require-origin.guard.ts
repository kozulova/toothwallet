import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';

import { ForbiddenOriginError } from '../http/problem.js';

export const ALLOWED_ORIGINS = Symbol('ALLOWED_ORIGINS');

/**
 * Protects endpoints that set or use the cookie against requests from other websites (CSRF).
 * Browsers always send `Origin` with a POST, so here a missing one is refused too. Everywhere else
 * `localAccess` lets tools such as curl through.
 */
@Injectable()
export class RequireOriginGuard implements CanActivate {
  constructor(@Inject(ALLOWED_ORIGINS) private readonly origins: readonly string[]) {}

  canActivate(context: ExecutionContext): boolean {
    const { origin } = context.switchToHttp().getRequest<Request>().headers;
    if (origin !== undefined && this.origins.includes(origin)) return true;
    throw new ForbiddenOriginError();
  }
}
