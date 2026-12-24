import type {
  AttachmentFilter,
  AttachmentRepository,
  NewAttachment,
  Page,
  PageRequest,
} from '@toothwallet/application';
import type { Attachment } from '@toothwallet/domain';
import { type Model, type QueryFilter, trusted } from 'mongoose';

import type { AttachmentDocument } from '../documents.js';
import {
  anyOf,
  definedOnly,
  parseId,
  requireId,
  skipped,
  toIdString,
  toReference,
  validated,
} from './helpers.js';

type Links = Partial<Pick<Attachment, 'familyMemberId' | 'visitId' | 'expenseId'>>;

export class MongoAttachmentRepository implements AttachmentRepository {
  constructor(private readonly model: Model<AttachmentDocument>) {}

  async create(familyId: string, attachment: NewAttachment): Promise<Attachment> {
    const document = await validated(() =>
      this.model.create({ ...withReferences(attachment), familyId: requireId(familyId) }),
    );
    return toAttachment(document);
  }

  async findById(familyId: string, id: string): Promise<Attachment | null> {
    const document = await this.find(familyId, id);
    return document && toAttachment(document);
  }

  async list(
    familyId: string,
    { memberId, kind, visitId, expenseId, linked }: AttachmentFilter,
    page: PageRequest,
  ): Promise<Page<Attachment>> {
    const query = definedOnly({
      familyId: requireId(familyId),
      familyMemberId: toReference(memberId),
      kind: kind && String(kind),
      visitId: toReference(visitId),
      expenseId: toReference(expenseId),
      ...(linked === false && { $and: [{ visitId: null }, { expenseId: null }] }),
      ...(linked === true && {
        $or: [{ visitId: trusted({ $ne: null }) }, { expenseId: trusted({ $ne: null }) }],
      }),
    }) as QueryFilter<AttachmentDocument>;
    const documents = await this.model
      .find(query)
      .skip(skipped(page))
      .limit(page.pageSize)
      .sort({ createdAt: -1, _id: -1 });
    const totalItems = await this.model.countDocuments(query);

    return { items: documents.map(toAttachment), totalItems };
  }

  async listStorageKeys(familyId: string): Promise<string[]> {
    return this.model.distinct('storageKey', { familyId: requireId(familyId) });
  }

  async listByLinks(
    familyId: string,
    { visitIds = [], expenseIds = [] }: Parameters<AttachmentRepository['listByLinks']>[1],
  ): Promise<Attachment[]> {
    const documents = await this.model
      .find({
        familyId: requireId(familyId),
        $or: [{ visitId: anyOf(visitIds) }, { expenseId: anyOf(expenseIds) }],
      })
      .sort({ createdAt: -1, _id: -1 });
    return documents.map(toAttachment);
  }

  async update(
    familyId: string,
    id: string,
    changes: Partial<Pick<Attachment, 'familyMemberId' | 'kind' | 'visitId' | 'expenseId'>>,
  ): Promise<Attachment | null> {
    const document = await this.find(familyId, id);
    if (!document) return null;

    await validated(() => document.set(withReferences(changes)).save());
    return toAttachment(document);
  }

  async moveWithLinks(
    familyId: string,
    { visitIds = [], expenseIds = [] }: Parameters<AttachmentRepository['moveWithLinks']>[1],
    familyMemberId: string,
  ): Promise<void> {
    await this.model.updateMany(
      {
        familyId: requireId(familyId),
        $or: [{ visitId: anyOf(visitIds) }, { expenseId: anyOf(expenseIds) }],
      },
      { $set: { familyMemberId: requireId(familyMemberId) } },
    );
  }

  async detachFromVisit(familyId: string, visitId: string): Promise<void> {
    await this.model.updateMany(
      { familyId: requireId(familyId), visitId: requireId(visitId) },
      { $set: { visitId: null } },
    );
  }

  async detachFromExpense(familyId: string, expenseId: string): Promise<void> {
    await this.model.updateMany(
      { familyId: requireId(familyId), expenseId: requireId(expenseId) },
      { $set: { expenseId: null } },
    );
  }

  async delete(familyId: string, id: string): Promise<boolean> {
    const result = await this.model.deleteOne({ _id: parseId(id), familyId: requireId(familyId) });
    return result.deletedCount === 1;
  }

  private async find(familyId: string, id: string) {
    const _id = parseId(id);
    return _id ? this.model.findOne({ _id, familyId: requireId(familyId) }) : null;
  }
}

function withReferences<T extends Links>(fields: T) {
  return definedOnly({
    ...fields,
    familyMemberId: toReference(fields.familyMemberId),
    visitId: toReference(fields.visitId),
    expenseId: toReference(fields.expenseId),
  });
}

function toAttachment(document: AttachmentDocument): Attachment {
  return {
    id: document._id.toHexString(),
    familyId: document.familyId.toHexString(),
    familyMemberId: document.familyMemberId.toHexString(),
    kind: document.kind,
    visitId: toIdString(document.visitId),
    expenseId: toIdString(document.expenseId),
    fileName: document.fileName,
    mimeType: document.mimeType,
    size: document.size,
    storageKey: document.storageKey,
    createdAt: document.createdAt,
  };
}
