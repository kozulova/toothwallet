import {
  EXPENSE_CATEGORIES,
  isCurrencyCode,
  MAX_LENGTH,
  normalizeAmount,
} from '@toothwallet/domain';
import { Schema, type Types } from 'mongoose';

import {
  baseOptions,
  calendarDate,
  oneOf,
  optionalReference,
  optionalText,
  familyId,
  familyMemberId,
  source,
} from './fields.js';

export const expenseSchema: Schema = new Schema(
  {
    familyId,
    familyMemberId,
    visitId: optionalReference,
    clinicId: {
      ...optionalReference,
      validate: {
        validator: function (this: { visitId?: unknown }, clinicId: unknown) {
          return clinicId === null || this.visitId === null;
        },
        message: 'must be empty for an expense that is linked to a visit',
      },
    },
    paymentDate: calendarDate,
    amount: {
      type: Schema.Types.Decimal128,
      required: true,
      set: (value: unknown) => {
        // Mongoose would convert it, but a number may already have lost precision.
        if (typeof value === 'number') throw new TypeError('Amounts must not be numbers');
        return value;
      },
      validate: {
        // Also checks the format, so that totals keep the currency's decimal places.
        validator: function (this: { currency?: unknown }, amount: Types.Decimal128) {
          const text = amount.toString();
          return normalizeAmount(text, String(this.currency)) === text;
        },
        message: "must be above zero, with the currency's decimal places",
      },
    },
    currency: {
      type: String,
      required: true,
      validate: { validator: isCurrencyCode, message: 'must be an ISO 4217 code' },
    },
    category: { type: String, enum: oneOf(EXPENSE_CATEGORIES), required: true },
    description: optionalText(MAX_LENGTH.description),
    source,
  },
  { ...baseOptions, collection: 'expenses', timestamps: true },
);

// List and date range
expenseSchema.index({ familyId: 1, paymentDate: -1, _id: -1 });
// Expenses of a member
expenseSchema.index({ familyId: 1, familyMemberId: 1, paymentDate: -1, _id: -1 });
// One currency over time: filter and spending chart
expenseSchema.index({ familyId: 1, currency: 1, paymentDate: -1, _id: -1 });
// Expenses of a visit
expenseSchema.index({ familyId: 1, visitId: 1 });
// Expenses of a clinic, and whether a clinic is in use
expenseSchema.index({ familyId: 1, clinicId: 1 });
