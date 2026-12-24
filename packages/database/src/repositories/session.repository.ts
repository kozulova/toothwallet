import type { NewSession, SessionRepository } from '@toothwallet/application';
import type { Session } from '@toothwallet/domain';
import { type Model, trusted } from 'mongoose';

import type { SessionDocument } from '../documents.js';
import { parseId, requireId, validated } from './helpers.js';

export class MongoSessionRepository implements SessionRepository {
  constructor(private readonly model: Model<SessionDocument>) {}

  async create({ id, userId, ...session }: NewSession): Promise<Session> {
    const document = await validated(() =>
      this.model.create({ ...session, _id: requireId(id), userId: requireId(userId) }),
    );
    return toSession(document);
  }

  async findById(id: string): Promise<Session | null> {
    const _id = parseId(id);
    const document = _id && (await this.model.findOne({ _id }));
    return document ? toSession(document) : null;
  }

  async rotate(
    current: Pick<Session, 'id' | 'userId' | 'refreshTokenHash'>,
    next: Pick<Session, 'refreshTokenHash' | 'expiresAt'>,
    now: Date,
  ): Promise<boolean> {
    const _id = parseId(current.id);
    const userId = parseId(current.userId);
    if (!_id || !userId) return false;

    const { refreshTokenHash } = current;
    const { modifiedCount } = await this.model.updateOne(
      { _id, userId, refreshTokenHash, revokedAt: null, expiresAt: trusted({ $gt: now }) },
      { $set: { ...next, previousTokenHash: refreshTokenHash, rotatedAt: now } },
      { runValidators: true },
    );
    return modifiedCount === 1;
  }

  async revoke(id: string, now: Date): Promise<void> {
    const _id = parseId(id);
    // Keeps the first time if it is repeated.
    if (_id) await this.model.updateOne({ _id, revokedAt: null }, { $set: { revokedAt: now } });
  }
}

function toSession(document: SessionDocument): Session {
  return {
    id: document._id.toHexString(),
    userId: document.userId.toHexString(),
    refreshTokenHash: document.refreshTokenHash,
    previousTokenHash: document.previousTokenHash,
    rotatedAt: document.rotatedAt,
    expiresAt: document.expiresAt,
    revokedAt: document.revokedAt,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}
