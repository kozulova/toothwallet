import type { AgentAuditLogRepository } from '@toothwallet/application';
import type { AgentAuditLog } from '@toothwallet/domain';
import type { Model } from 'mongoose';

import type { AgentAuditLogDocument } from '../documents.js';
import { requireId, toReference, validated } from './helpers.js';

export class MongoAgentAuditLogRepository implements AgentAuditLogRepository {
  constructor(private readonly model: Model<AgentAuditLogDocument>) {}

  async append(ownerId: string, entry: Omit<AgentAuditLog, 'id' | 'ownerId'>): Promise<void> {
    await validated(() =>
      this.model.create({
        ...entry,
        resourceId: toReference(entry.resourceId),
        ownerId: requireId(ownerId),
      }),
    );
  }
}
