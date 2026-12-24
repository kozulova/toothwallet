import { MAX_LENGTH, RELATIONSHIPS } from '@toothwallet/domain';
import { Schema } from 'mongoose';

import { baseOptions, oneOf, optionalCalendarDate, optionalText, requiredText } from './fields.js';

export const familyMemberSchema: Schema = new Schema(
  {
    familyId: { type: Schema.Types.ObjectId, ref: 'Family', required: true, immutable: true },
    firstName: requiredText(MAX_LENGTH.name),
    lastName: optionalText(MAX_LENGTH.name),
    relationship: { type: String, enum: oneOf(RELATIONSHIPS), required: true },
    dateOfBirth: optionalCalendarDate,
    archivedAt: {
      type: Date,
      default: null,
      validate: {
        validator: function (this: { relationship: string }, value: Date | null) {
          return value === null || this.relationship !== 'self';
        },
        message: "must be empty for the owner's profile",
      },
    },
  },
  { ...baseOptions, collection: 'family_members', timestamps: true },
);

familyMemberSchema.index({ familyId: 1, createdAt: 1 });
// Exactly one profile of the owner. Other relationships can occur any number of times.
familyMemberSchema.index(
  { familyId: 1 },
  { unique: true, partialFilterExpression: { relationship: 'self' } },
);
