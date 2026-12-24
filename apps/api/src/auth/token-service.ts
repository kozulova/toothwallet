import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { unauthenticated } from '@toothwallet/application';
import type { ApiEnv } from '@toothwallet/config';
import * as z from 'zod';

const ALGORITHM = 'HS256';
const ISSUER = 'toothwallet';
const AUDIENCE = 'toothwallet-api';

type TokenType = 'access' | 'refresh';

/** Who a token is for. */
export interface TokenOwner {
  userId: string;
  sessionId: string;
}

type TokenSettings = Pick<
  ApiEnv,
  'JWT_ACCESS_SECRET' | 'JWT_ACCESS_TTL' | 'JWT_REFRESH_SECRET' | 'JWT_REFRESH_TTL'
>;

const mongoId = z.string().regex(/^[0-9a-f]{24}$/);

/** Signs and checks both kinds of JWT. Each has its own secret and says its type in `typ`. */
@Injectable()
export class TokenService {
  private readonly jwt = new JwtService();
  private readonly settings: Record<TokenType, { secret: string; expiresIn: number }>;

  constructor(env: TokenSettings) {
    this.settings = {
      access: { secret: env.JWT_ACCESS_SECRET, expiresIn: env.JWT_ACCESS_TTL },
      refresh: { secret: env.JWT_REFRESH_SECRET, expiresIn: env.JWT_REFRESH_TTL },
    };
  }

  async sign(typ: TokenType, owner: TokenOwner): Promise<{ token: string; expiresAt: Date }> {
    const { secret, expiresIn } = this.settings[typ];
    const issuedAt = Math.floor(Date.now() / 1000);
    const token = await this.jwt.signAsync(
      { sid: owner.sessionId, typ, iat: issuedAt },
      {
        secret,
        expiresIn,
        algorithm: ALGORITHM,
        issuer: ISSUER,
        audience: AUDIENCE,
        subject: owner.userId,
        // Makes two tokens from the same second different.
        jwtid: randomUUID(),
      },
    );
    return { token, expiresAt: new Date((issuedAt + expiresIn) * 1000) };
  }

  /** Every problem gives the same error, so that nobody learns what was wrong. */
  async verify(typ: TokenType, token: string): Promise<TokenOwner> {
    try {
      const claims: unknown = await this.jwt.verifyAsync(token, {
        secret: this.settings[typ].secret,
        // Without this list, the token itself would choose how it is checked.
        algorithms: [ALGORITHM],
        issuer: ISSUER,
        audience: AUDIENCE,
      });
      const { sub, sid } = z
        .object({ sub: mongoId, sid: mongoId, typ: z.literal(typ), exp: z.number() })
        .parse(claims);
      return { userId: sub, sessionId: sid };
    } catch {
      throw unauthenticated();
    }
  }
}
