import type { FamilyMemberFields, FamilyMemberRepository } from '@toothwallet/application';
import type { FamilyMember, Relationship } from '@toothwallet/domain';
import { type Model, trusted } from 'mongoose';

import type { FamilyMemberDocument } from '../documents.js';
import { anyOf, definedOnly, parseId, refuseDuplicates, requireId, validated } from './helpers.js';

export class MongoFamilyMemberRepository implements FamilyMemberRepository {
  constructor(private readonly model: Model<FamilyMemberDocument>) {}

  async create(
    familyId: string,
    fields: FamilyMemberFields & { relationship: Relationship },
  ): Promise<FamilyMember> {
    const document = await refuseDuplicates(() =>
      this.model.create({ ...fields, familyId: requireId(familyId) }),
    );
    return toMember(document);
  }

  async findById(familyId: string, id: string): Promise<FamilyMember | null> {
    const document = await this.find(familyId, id);
    return document && toMember(document);
  }

  async findByIds(familyId: string, ids: readonly string[]): Promise<FamilyMember[]> {
    const documents = await this.model.find({ _id: anyOf(ids), familyId: requireId(familyId) });
    return documents.map(toMember);
  }

  async findOwner(familyId: string): Promise<FamilyMember | null> {
    const document = await this.model.findOne({
      familyId: requireId(familyId),
      relationship: 'self',
    });
    return document && toMember(document);
  }

  async list(familyId: string, { archived }: { archived: boolean }): Promise<FamilyMember[]> {
    const documents = await this.model
      .find({
        familyId: requireId(familyId),
        archivedAt: archived ? trusted({ $ne: null }) : null,
      })
      .sort({ createdAt: 1, _id: 1 });
    // The owner first, even if the profile had to be created again later.
    const isOwner = ({ relationship }: FamilyMember) => relationship === 'self';
    return documents.map(toMember).sort((a, b) => Number(isOwner(b)) - Number(isOwner(a)));
  }

  async update(
    familyId: string,
    id: string,
    changes: Partial<FamilyMemberFields>,
  ): Promise<FamilyMember | null> {
    const document = await this.find(familyId, id);
    if (!document) return null;

    await validated(() => document.set(definedOnly(changes)).save());
    return toMember(document);
  }

  async setArchived(
    familyId: string,
    id: string,
    archivedAt: Date | null,
  ): Promise<FamilyMember | null> {
    const document = await this.find(familyId, id);
    if (!document || (document.archivedAt === null) === (archivedAt === null)) return null;

    await validated(() => document.set({ archivedAt }).save());
    return toMember(document);
  }

  private async find(familyId: string, id: string) {
    const _id = parseId(id);
    return _id ? this.model.findOne({ _id, familyId: requireId(familyId) }) : null;
  }
}

function toMember(document: FamilyMemberDocument): FamilyMember {
  return {
    id: document._id.toHexString(),
    familyId: document.familyId.toHexString(),
    firstName: document.firstName,
    lastName: document.lastName,
    relationship: document.relationship,
    dateOfBirth: document.dateOfBirth,
    archivedAt: document.archivedAt,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}
