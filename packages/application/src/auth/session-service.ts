import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { DomainError, type Session } from '@toothwallet/domain';

import type { Clock } from '../ports.js';
import type { Repositories } from '../repositories.js';

/**
 * How long the previous token is tolerated. Two tabs that refresh at the same moment both send it,
 * and only one of them can win.
 */
const SIMULTANEOUS_MS = 10_000;

interface SignedToken {
  token: string;
  expiresAt: Date;
}

interface SessionKey {
  id: string;
  userId: string;
}

/** A refresh token was used again after it had been replaced. Either it or its successor is stolen. */
export class RefreshTokenReusedError extends DomainError {
  constructor(readonly sessionId: string) {
    super('UNAUTHENTICATED', NOT_SIGNED_IN);
  }
}

const NOT_SIGNED_IN = 'Sign in to continue.';
export const unauthenticated = (): DomainError => new DomainError('UNAUTHENTICATED', NOT_SIGNED_IN);

/** Signed-in browsers. Knows refresh tokens only as hashes. Not built by `createServices`. */
export class SessionService {
  constructor(
    private readonly repositories: Pick<Repositories, 'sessions'>,
    private readonly clock: Clock,
  ) {}

  /** An ID for a new session. It is needed before `start`, because the token contains it. */
  newId(): string {
    return randomBytes(12).toString('hex');
  }

  async start({ id, userId }: SessionKey, { token, expiresAt }: SignedToken): Promise<void> {
    await this.repositories.sessions.create({
      id,
      userId,
      refreshTokenHash: hash(token),
      expiresAt,
    });
  }

  /** Replaces the refresh token. The signature of `current` must have been checked before. */
  async rotate({ id, userId }: SessionKey, current: string, next: SignedToken): Promise<void> {
    const { sessions } = this.repositories;
    const now = this.clock.now();
    const currentHash = hash(current);

    // One atomic step, so of several simultaneous requests exactly one succeeds.
    const isRotated = await sessions.rotate(
      { id, userId, refreshTokenHash: currentHash },
      { refreshTokenHash: hash(next.token), expiresAt: next.expiresAt },
      now,
    );
    if (isRotated) return;

    const session = await sessions.findById(id);
    if (!session || session.userId !== userId || !isLive(session, now)) throw unauthenticated();
    if (wasJustReplaced(session, currentHash, now)) {
      throw new DomainError('REFRESH_CONFLICT', 'Another request has just refreshed the session.');
    }

    await sessions.revoke(id, now);
    throw new RefreshTokenReusedError(id);
  }

  async revoke(id: string): Promise<void> {
    await this.repositories.sessions.revoke(id, this.clock.now());
  }
}

/** Without a salt, because the token is long and random. A password would need more. */
const hash = (token: string): string => createHash('sha256').update(token).digest('hex');

const isLive = ({ revokedAt, expiresAt }: Session, now: Date): boolean =>
  revokedAt === null && expiresAt > now;

function wasJustReplaced(session: Session, currentHash: string, now: Date): boolean {
  const { previousTokenHash, rotatedAt } = session;
  return (
    previousTokenHash !== null &&
    rotatedAt !== null &&
    now.getTime() - rotatedAt.getTime() <= SIMULTANEOUS_MS &&
    timingSafeEqual(Buffer.from(previousTokenHash), Buffer.from(currentHash))
  );
}
