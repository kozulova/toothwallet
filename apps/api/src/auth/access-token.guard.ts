import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FamilyService, unauthenticated, UserService } from '@toothwallet/application';
import type { Request } from 'express';

import { rememberSignedIn } from '../http/request-context.js';
import { TokenService } from './token-service.js';

const IS_PUBLIC = 'isPublic';

/** For the few endpoints that work without an access token. All others are protected. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * Runs for every endpoint. Lets only requests with a valid access token of an active user through,
 * and finds the family of the user. This is the only source of a family ID.
 */
@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(TokenService) private readonly tokens: TokenService,
    @Inject(UserService) private readonly users: UserService,
    @Inject(FamilyService) private readonly families: FamilyService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.get<boolean | undefined>(IS_PUBLIC, context.getHandler())) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const token = /^Bearer ([\w.-]+)$/i.exec(request.headers.authorization ?? '')?.[1];
    if (!token) throw unauthenticated();

    const { userId } = await this.tokens.verify('access', token);
    // The token stays valid for some minutes after a user was deactivated.
    const [familyId] = await Promise.all([
      this.families.idOf(userId),
      this.users.getActive(userId),
    ]);
    // Cannot happen after signing in. Signing in again creates it.
    if (!familyId) throw unauthenticated();

    rememberSignedIn(request, { userId, familyId });
    return true;
  }
}
