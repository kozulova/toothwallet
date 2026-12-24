import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { RequestContext } from '@toothwallet/application';
import type { Request } from 'express';

interface SignedIn {
  userId: string;
  familyId: string;
}

const signedIn = new WeakMap<Request, SignedIn>();

/** Called only by the AccessTokenGuard. Nothing else decides who a request is for. */
export function rememberSignedIn(request: Request, values: SignedIn): void {
  signedIn.set(request, values);
}

function current(host: ExecutionContext): SignedIn {
  const values = signedIn.get(host.switchToHttp().getRequest<Request>());
  if (!values) throw new Error('A public endpoint cannot ask who is signed in.');
  return values;
}

/**
 * Injects the RequestContext into a controller method. The family owns the records, so its ID is
 * their `familyId`.
 */
export const Context = createParamDecorator(
  (_: unknown, host: ExecutionContext): RequestContext => ({
    familyId: current(host).familyId,
    source: 'web',
  }),
);

export const CurrentUserId = createParamDecorator(
  (_: unknown, host: ExecutionContext) => current(host).userId,
);

export const CurrentFamilyId = createParamDecorator(
  (_: unknown, host: ExecutionContext) => current(host).familyId,
);
