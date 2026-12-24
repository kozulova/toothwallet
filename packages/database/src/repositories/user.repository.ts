import type { NewUser, UserProfile, UserRepository } from '@toothwallet/application';
import { type Identity, normalizeEmail, type User } from '@toothwallet/domain';
import { type Model, trusted } from 'mongoose';

import type { UserDocument } from '../documents.js';
import { definedOnly, parseId, refuseDuplicates } from './helpers.js';

export class MongoUserRepository implements UserRepository {
  constructor(private readonly model: Model<UserDocument>) {}

  async create({ identity, ...profile }: NewUser): Promise<User> {
    const document = await refuseDuplicates(() =>
      this.model.create({
        ...profile,
        emailNormalized: normalizeEmail(profile.email),
        identities: [identity],
      }),
    );
    return toUser(document);
  }

  async findById(id: string): Promise<User | null> {
    const _id = parseId(id);
    const document = _id && (await this.model.findOne({ _id }));
    return document ? toUser(document) : null;
  }

  async findByIdentity({ provider, providerId }: Identity): Promise<User | null> {
    const document = await this.model.findOne({
      // Both must match in the same identity. String() keeps operators out.
      identities: trusted({
        $elemMatch: { provider: String(provider), providerId: String(providerId) },
      }),
    });
    return document && toUser(document);
  }

  async updateProfile(id: string, changes: Partial<UserProfile>): Promise<User | null> {
    const _id = parseId(id);
    const document = _id && (await this.model.findOne({ _id }));
    if (!document) return null;

    document.set(definedOnly(changes));
    document.emailNormalized = normalizeEmail(document.email);
    await refuseDuplicates(() => document.save());
    return toUser(document);
  }
}

function toUser(document: UserDocument): User {
  return {
    id: document._id.toHexString(),
    email: document.email,
    name: document.name,
    avatarUrl: document.avatarUrl,
    identities: document.identities.map(({ provider, providerId }) => ({ provider, providerId })),
    isActive: document.isActive,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}
