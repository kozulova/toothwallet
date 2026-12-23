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

type Links = Partial<Pick<Attachment, 'visitId' | 'expenseId'>>;

export class MongoAttachmentRepository implements AttachmentRepository {
  constructor(private readonly model: Model<AttachmentDocument>) {}

  async create(ownerId: string, attachment: NewAttachment): Promise<Attachment> {
    const document = await validated(() =>
      this.model.create({ ...withReferences(attachment), ownerId: requireId(ownerId) }),
    );
    return toAttachment(document);
  }

  async findById(ownerId: string, id: string): Promise<Attachment | null> {
    const document = await this.find(ownerId, id);
    return document && toAttachment(document);
  }

  async list(
    ownerId: string,
    { kind, visitId, expenseId, linked }: AttachmentFilter,
    page: PageRequest,
  ): Promise<Page<Attachment>> {
    const query = definedOnly({
      ownerId: requireId(ownerId),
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

  async listStorageKeys(ownerId: string): Promise<string[]> {
    return this.model.distinct('storageKey', { ownerId: requireId(ownerId) });
  }

  async listByLinks(
    ownerId: string,
    { visitIds = [], expenseIds = [] }: Parameters<AttachmentRepository['listByLinks']>[1],
  ): Promise<Attachment[]> {
    const documents = await this.model
      .find({
        ownerId: requireId(ownerId),
        $or: [{ visitId: anyOf(visitIds) }, { expenseId: anyOf(expenseIds) }],
      })
      .sort({ createdAt: -1, _id: -1 });
    return documents.map(toAttachment);
  }

  async update(
    ownerId: string,
    id: string,
    changes: Partial<Pick<Attachment, 'kind' | 'visitId' | 'expenseId'>>,
  ): Promise<Attachment | null> {
    const document = await this.find(ownerId, id);
    if (!document) return null;

    await validated(() => document.set(withReferences(changes)).save());
    return toAttachment(document);
  }

  async detachFromVisit(ownerId: string, visitId: string): Promise<void> {
    await this.model.updateMany(
      { ownerId: requireId(ownerId), visitId: requireId(visitId) },
      { $set: { visitId: null } },
    );
  }

  async detachFromExpense(ownerId: string, expenseId: string): Promise<void> {
    await this.model.updateMany(
      { ownerId: requireId(ownerId), expenseId: requireId(expenseId) },
      { $set: { expenseId: null } },
    );
  }

  async delete(ownerId: string, id: string): Promise<boolean> {
    const result = await this.model.deleteOne({ _id: parseId(id), ownerId: requireId(ownerId) });
    return result.deletedCount === 1;
  }

  private async find(ownerId: string, id: string) {
    const _id = parseId(id);
    return _id ? this.model.findOne({ _id, ownerId: requireId(ownerId) }) : null;
  }
}

function withReferences<T extends Links>(fields: T) {
  return definedOnly({
    ...fields,
    visitId: toReference(fields.visitId),
    expenseId: toReference(fields.expenseId),
  });
}

function toAttachment(document: AttachmentDocument): Attachment {
  return {
    id: document._id.toHexString(),
    ownerId: document.ownerId.toHexString(),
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
