import type { AgentDraftRepository, NewAgentDraft } from '@toothwallet/application';
import type { AgentDraft, DraftResult } from '@toothwallet/domain';
import { type Model, trusted } from 'mongoose';

import type { AgentDraftDocument } from '../documents.js';
import { parseId, requireId, toIdString, toReference, validated } from './helpers.js';

export class MongoAgentDraftRepository implements AgentDraftRepository {
  constructor(private readonly model: Model<AgentDraftDocument>) {}

  async create(ownerId: string, draft: NewAgentDraft): Promise<AgentDraft> {
    const document = await validated(() =>
      this.model.create({
        ...draft,
        agentConnectionId: toReference(draft.agentConnectionId ?? null),
        ownerId: requireId(ownerId),
      }),
    );
    return toDraft(document);
  }

  async findById(ownerId: string, id: string): Promise<AgentDraft | null> {
    const _id = parseId(id);
    const document = _id && (await this.model.findOne({ _id, ownerId: requireId(ownerId) }));
    return document ? toDraft(document) : null;
  }

  async confirm(
    ownerId: string,
    id: string,
    now: Date,
    keepUntil: Date,
  ): Promise<AgentDraft | null> {
    const _id = parseId(id);
    if (!_id) return null;

    const document = await this.model.findOneAndUpdate(
      {
        _id,
        ownerId: requireId(ownerId),
        status: 'pending',
        expiresAt: trusted({ $gt: now }),
        missingFields: trusted({ $size: 0 }),
      },
      { $set: { status: 'confirmed', expiresAt: keepUntil } },
      { returnDocument: 'after' },
    );
    return document && toDraft(document);
  }

  async setResult(ownerId: string, id: string, result: DraftResult): Promise<void> {
    await this.model.updateOne(
      { _id: requireId(id), ownerId: requireId(ownerId), status: 'confirmed' },
      {
        $set: {
          result: {
            clinicId: toReference(result.clinicId),
            visitId: toReference(result.visitId),
            expenseIds: result.expenseIds.map(requireId),
          },
        },
      },
    );
  }

  async cancel(ownerId: string, id: string, keepUntil: Date): Promise<AgentDraft | null> {
    const _id = parseId(id);
    if (!_id) return null;

    const document = await this.model.findOneAndUpdate(
      { _id, ownerId: requireId(ownerId), status: 'pending' },
      { $set: { status: 'cancelled', expiresAt: keepUntil } },
      { returnDocument: 'after' },
    );
    return document && toDraft(document);
  }
}

function toDraft(document: AgentDraftDocument): AgentDraft {
  return {
    id: document._id.toHexString(),
    ownerId: document.ownerId.toHexString(),
    agentConnectionId: toIdString(document.agentConnectionId),
    operationType: document.operationType,
    payload: document.payload,
    status: document.status,
    missingFields: [...document.missingFields],
    result: document.result && {
      clinicId: toIdString(document.result.clinicId),
      visitId: toIdString(document.result.visitId),
      expenseIds: document.result.expenseIds.map((id) => id.toHexString()),
    },
    expiresAt: document.expiresAt,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}
