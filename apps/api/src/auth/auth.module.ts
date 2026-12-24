import { type DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import type { ApiEnv } from '@toothwallet/config';
import type { OAuth2Client } from 'google-auth-library';

import { AccessTokenGuard } from './access-token.guard.js';
import { AuthController } from './auth.controller.js';
import { GoogleVerifier } from './google-verifier.js';
import { RefreshCookie } from './refresh-cookie.js';
import { ALLOWED_ORIGINS } from './require-origin.guard.js';
import { TokenService } from './token-service.js';

@Module({})
export class AuthModule {
  static register(env: ApiEnv, google: OAuth2Client): DynamicModule {
    return {
      module: AuthModule,
      // The limits are at the endpoints in AuthController. This is only the default.
      imports: [ThrottlerModule.forRoot([{ limit: 30, ttl: 60_000 }])],
      controllers: [AuthController],
      providers: [
        {
          provide: GoogleVerifier,
          useFactory: () => new GoogleVerifier(google, env.GOOGLE_CLIENT_ID),
        },
        { provide: APP_GUARD, useClass: AccessTokenGuard },
        { provide: TokenService, useFactory: () => new TokenService(env) },
        { provide: RefreshCookie, useFactory: () => new RefreshCookie(env) },
        { provide: ALLOWED_ORIGINS, useValue: env.ALLOWED_ORIGINS },
      ],
    };
  }
}
