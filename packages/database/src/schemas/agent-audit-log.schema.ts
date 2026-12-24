import { AUDIT_ACTIONS, AUDIT_RESOURCE_TYPES, OPERATION_STATUSES } from '@toothwallet/domain';
import { Schema } from 'mongoose';

import { baseOptions, oneOf, optionalReference, familyId } from './fields.js';

/** Records what an agent did. Holds no record contents, only a reference. */
export const agentAuditLogSchema: Schema = new Schema(
  {
    familyId,
    action: { type: String, enum: oneOf(AUDIT_ACTIONS), required: true },
    resourceType: { type: String, enum: oneOf(AUDIT_RESOURCE_TYPES), required: true },
    resourceId: optionalReference,
    operationStatus: { type: String, enum: oneOf(OPERATION_STATUSES), required: true },
    timestamp: { type: Date, required: true },
  },
  { ...baseOptions, collection: 'agent_audit_logs' },
);

agentAuditLogSchema.index({ familyId: 1, timestamp: -1 });
