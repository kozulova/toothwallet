import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Logger,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  RefreshTokenReusedError,
  SessionService,
  unauthenticated,
  UserService,
} from '@toothwallet/application';
import { DomainError } from '@toothwallet/domain';
import {
  type AuthSessionDto,
  authSessionSchema,
  type GoogleSignInInput,
  googleSignInSchema,
  type UserDto,
  userSchema,
} from '@toothwallet/shared';
import type { Request, Response } from 'express';

import { Documented } from '../http/api-docs.js';
import { CurrentUserId } from '../http/request-context.js';
import { Public } from './access-token.guard.js';
import { GoogleVerifier } from './google-verifier.js';
import { RefreshCookie } from './refresh-cookie.js';
import { RequireOriginGuard } from './require-origin.guard.js';
import { TokenService } from './token-service.js';

const perMinute = (limit: number) => Throttle({ default: { limit, ttl: 60_000 } });

@ApiTags('Authentication')
@Controller('auth')
@UseGuards(ThrottlerGuard)
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    @Inject(GoogleVerifier) private readonly google: GoogleVerifier,
    @Inject(UserService) private readonly users: UserService,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(TokenService) private readonly tokens: TokenService,
    @Inject(RefreshCookie) private readonly cookie: RefreshCookie,
  ) {}

  @Post('google')
  @Public()
  @HttpCode(200)
  @perMinute(10)
  @UseGuards(RequireOriginGuard)
  @Documented({
    summary: 'Sign in with a Google ID token. Creates the user the first time',
    response: authSessionSchema,
    body: googleSignInSchema,
    problems: [400, 401, 403, 409, 429, 503],
  })
  async signIn(
    @Body({ schema: googleSignInSchema }) { idToken }: GoogleSignInInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthSessionDto> {
    const user = await this.users.signIn(await this.google.verify(idToken));

    // The new cookie replaces that of an earlier session, which nobody could end afterwards.
    await this.endSession(request);
    const session = { id: this.sessions.newId(), userId: user.id };
    const refresh = await this.tokens.sign('refresh', owner(session));
    await this.sessions.start(session, refresh);

    this.cookie.set(response, refresh.token, refresh.expiresAt);
    const { token: accessToken } = await this.tokens.sign('access', owner(session));
    return { accessToken, user };
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  @perMinute(30)
  @UseGuards(RequireOriginGuard)
  @ApiCookieAuth()
  @Documented({
    summary: 'Get a new access token with the refresh cookie, which is replaced too',
    response: authSessionSchema,
    problems: [401, 403, 409, 429],
  })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthSessionDto> {
    try {
      const current = this.cookie.read(request);
      if (!current) throw unauthenticated();
      const { userId, sessionId } = await this.tokens.verify('refresh', current);
      const session = { id: sessionId, userId };

      const user = await this.users.getActive(userId);
      const next = await this.tokens.sign('refresh', owner(session));
      await this.sessions.rotate(session, current, next);

      this.cookie.set(response, next.token, next.expiresAt);
      const { token: accessToken } = await this.tokens.sign('access', owner(session));
      return { accessToken, user };
    } catch (error) {
      if (error instanceof RefreshTokenReusedError) {
        this.logger.warn(`Ended session ${error.sessionId}: an old refresh token was used again`);
      }
      // Not after REFRESH_CONFLICT or a failure of the database: the browser may still be signed in.
      if (error instanceof DomainError && error.code === 'UNAUTHENTICATED') {
        this.cookie.clear(response);
      }
      throw error;
    }
  }

  @Post('logout')
  @Public()
  @HttpCode(204)
  @SkipThrottle()
  @UseGuards(RequireOriginGuard)
  @ApiCookieAuth()
  @Documented({
    summary: 'End the session and remove the cookie. Works without a session too',
    status: 204,
    problems: [403],
  })
  async signOut(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.endSession(request);
    this.cookie.clear(response);
  }

  @Get('me')
  @SkipThrottle()
  @Documented({ summary: 'The signed-in user', response: userSchema })
  me(@CurrentUserId() userId: string): Promise<UserDto> {
    return this.users.getActive(userId);
  }

  /** Ends the session of the cookie, if there is a valid one. */
  private async endSession(request: Request): Promise<void> {
    const token = this.cookie.read(request);
    const current = token && (await this.tokens.verify('refresh', token).catch(() => null));
    if (current) await this.sessions.revoke(current.sessionId);
  }
}

const owner = ({ id, userId }: { id: string; userId: string }) => ({ sessionId: id, userId });
