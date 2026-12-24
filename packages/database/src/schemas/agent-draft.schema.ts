import { DRAFT_OPERATIONS, DRAFT_STATUSES } from '@toothwallet/domain';
import { Schema } from 'mongoose';

import { baseOptions, oneOf, optionalReference, familyId } from './fields.js';

function isPlainObject(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const resultSchema = new Schema(
  {
    clinicId: optionalReference,
    visitId: optionalReference,
    expenseIds: { type: [Schema.Types.ObjectId], default: [] },
  },
  { strict: 'throw', _id: false },
);

export const agentDraftSchema: Schema = new Schema(
  {
    familyId,
    agentConnectionId: { ...optionalReference, immutable: true },
    operationType: {
      type: String,
      enum: oneOf(DRAFT_OPERATIONS),
      required: true,
      immutable: true,
    },
    // Its content depends on operationType and is validated by the application layer.
    payload: {
      type: Schema.Types.Mixed,
      required: true,
      immutable: true,
      validate: { validator: isPlainObject, message: 'must be an object' },
    },
    status: { type: String, enum: oneOf(DRAFT_STATUSES), default: 'pending', required: true },
    missingFields: { type: [String], default: [], immutable: true },
    result: { type: resultSchema, default: null },
    expiresAt: { type: Date, required: true },
  },
  // minimize would remove empty objects from the payload.
  { ...baseOptions, collection: 'agent_drafts', timestamps: true, minimize: false },
);

// MongoDB deletes a draft once expiresAt has passed. This can take a minute or more.
agentDraftSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
