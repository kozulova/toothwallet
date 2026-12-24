import type { FamilyRepository, NewFamily } from '@toothwallet/application';
import type { Family } from '@toothwallet/domain';
import type { Model } from 'mongoose';

import type { FamilyDocument } from '../documents.js';
import { refuseDuplicates, requireId, validated } from './helpers.js';

export class MongoFamilyRepository implements FamilyRepository {
  constructor(private readonly model: Model<FamilyDocument>) {}

  async create({ id, ownerUserId, name }: NewFamily): Promise<Family> {
    const document = await refuseDuplicates(() =>
      this.model.create({
        ...(id !== undefined && { _id: requireId(id) }),
        ownerUserId: requireId(ownerUserId),
        name,
      }),
    );
    return toFamily(document);
  }

  async findById(id: string): Promise<Family | null> {
    const document = await this.model.findOne({ _id: requireId(id) });
    return document && toFamily(document);
  }

  async findByOwner(userId: string): Promise<Family | null> {
    const document = await this.model.findOne({ ownerUserId: requireId(userId) });
    return document && toFamily(document);
  }

  async listIds(): Promise<string[]> {
    const documents = await this.model.find({}, { _id: 1 });
    return documents.map(({ _id }) => _id.toHexString());
  }

  async rename(id: string, name: string): Promise<Family | null> {
    const document = await this.model.findOne({ _id: requireId(id) });
    if (!document) return null;

    await validated(() => document.set({ name }).save());
    return toFamily(document);
  }
}

function toFamily(document: FamilyDocument): Family {
  return {
    id: document._id.toHexString(),
    ownerUserId: document.ownerUserId.toHexString(),
    name: document.name,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}
