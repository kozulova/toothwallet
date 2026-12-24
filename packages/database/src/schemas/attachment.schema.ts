import { ATTACHMENT_KINDS, ATTACHMENT_MIME_TYPES, MAX_LENGTH } from '@toothwallet/domain';
import { Schema } from 'mongoose';

import {
  baseOptions,
  oneOf,
  optionalReference,
  familyId,
  familyMemberId,
  requiredText,
} from './fields.js';

/** Describes a file. The file itself is never stored in MongoDB. */
export const attachmentSchema: Schema = new Schema(
  {
    familyId,
    familyMemberId,
    kind: { type: String, enum: oneOf(ATTACHMENT_KINDS), required: true },
    visitId: optionalReference,
    expenseId: {
      ...optionalReference,
      validate: {
        validator: function (this: { visitId?: unknown }, expenseId: unknown) {
          return expenseId === null || this.visitId === null;
        },
        message: 'must be empty for a file that is linked to a visit',
      },
    },
    fileName: requiredText(MAX_LENGTH.fileName),
    mimeType: { type: String, enum: oneOf(ATTACHMENT_MIME_TYPES), required: true },
    size: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isSafeInteger, message: 'must be a whole number of bytes' },
    },
    storageKey: { type: String, required: true, immutable: true },
  },
  {
    ...baseOptions,
    collection: 'attachments',
    timestamps: { createdAt: true, updatedAt: false },
  },
);

// All files
attachmentSchema.index({ familyId: 1, createdAt: -1, _id: -1 });
// Files of a member
attachmentSchema.index({ familyId: 1, familyMemberId: 1, createdAt: -1, _id: -1 });
// Files of a visit or an expense
attachmentSchema.index({ familyId: 1, visitId: 1 });
attachmentSchema.index({ familyId: 1, expenseId: 1 });
// Two records must never point at the same file
attachmentSchema.index({ storageKey: 1 }, { unique: true });
