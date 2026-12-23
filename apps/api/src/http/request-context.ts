import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { RequestContext } from '@toothwallet/application';
import type { ApiEnv } from '@toothwallet/config';
import type { NextFunction, Request, Response } from 'express';

const contexts = new WeakMap<Request, RequestContext>();

/**
 * Says who each request is for. There is one local user, so it is always the same owner. With
 * authentication, this is the only place in the API that changes (ADR 0005).
 */
export function requestContext(env: Pick<ApiEnv, 'LOCAL_OWNER_ID'>) {
  return (request: Request, _: Response, next: NextFunction): void => {
    contexts.set(request, { ownerId: env.LOCAL_OWNER_ID, source: 'web' });
    next();
  };
}

/** Injects the RequestContext into a controller method. */
export const Context = createParamDecorator((_: unknown, host: ExecutionContext) =>
  contexts.get(host.switchToHttp().getRequest<Request>()),
);
