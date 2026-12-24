import {
  isTooth,
  MAX_LENGTH,
  MAX_TREATMENTS_PER_VISIT,
  TOOTH_SYSTEM,
  TREATMENT_TYPES,
} from '@toothwallet/domain';
import { Schema } from 'mongoose';

import {
  baseOptions,
  calendarDate,
  oneOf,
  optionalReference,
  optionalText,
  familyId,
  familyMemberId,
  requiredText,
  source,
} from './fields.js';

const dentistSchema = new Schema(
  {
    name: requiredText(MAX_LENGTH.name),
    specialty: optionalText(MAX_LENGTH.name),
  },
  { strict: 'throw', _id: false },
);

const treatmentSchema = new Schema(
  {
    type: { type: String, enum: oneOf(TREATMENT_TYPES), required: true },
    description: {
      ...optionalText(MAX_LENGTH.description),
      // "Other" says nothing by itself.
      required: function (this: { type?: unknown }) {
        return this.type === 'other';
      },
    },
    toothNumbers: {
      type: [Number],
      default: [],
      set: (teeth: unknown) =>
        Array.isArray(teeth) ? [...(teeth as number[])].sort((a, b) => a - b) : teeth,
      validate: [
        {
          validator: (teeth: number[]) => teeth.every(isTooth),
          message: 'must be teeth in FDI notation',
        },
        {
          validator: (teeth: number[]) => new Set(teeth).size === teeth.length,
          message: 'must not repeat a tooth',
        },
      ],
    },
    toothSystem: { type: String, enum: [TOOTH_SYSTEM], default: TOOTH_SYSTEM, required: true },
  },
  { strict: 'throw' },
);

export const dentalVisitSchema: Schema = new Schema(
  {
    familyId,
    familyMemberId,
    visitDate: calendarDate,
    clinicId: optionalReference,
    dentist: { type: dentistSchema, default: null },
    treatments: {
      type: [treatmentSchema],
      default: [],
      validate: {
        validator: (treatments: unknown[]) => treatments.length <= MAX_TREATMENTS_PER_VISIT,
        message: `must have at most ${MAX_TREATMENTS_PER_VISIT} items`,
      },
    },
    notes: optionalText(MAX_LENGTH.notes),
    source,
  },
  { ...baseOptions, collection: 'dental_visits', timestamps: true },
);

// Timeline and date range
dentalVisitSchema.index({ familyId: 1, visitDate: -1, _id: -1 });
// Timeline of a member
dentalVisitSchema.index({ familyId: 1, familyMemberId: 1, visitDate: -1, _id: -1 });
// Visits of a clinic, and whether a clinic is in use
dentalVisitSchema.index({ familyId: 1, clinicId: 1, visitDate: -1, _id: -1 });
// Tooth history, which always concerns one member
dentalVisitSchema.index({
  familyId: 1,
  familyMemberId: 1,
  'treatments.toothNumbers': 1,
  visitDate: -1,
  _id: -1,
});
