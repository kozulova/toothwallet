import { MAX_LENGTH } from '@toothwallet/domain';
import { Schema } from 'mongoose';

import { baseOptions, requiredText } from './fields.js';

export const familySchema: Schema = new Schema(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    name: requiredText(MAX_LENGTH.name),
  },
  { ...baseOptions, collection: 'families', timestamps: true },
);

// One family per user, also when two requests try to create it at the same time.
familySchema.index({ ownerUserId: 1 }, { unique: true });
