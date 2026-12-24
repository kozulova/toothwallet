import { MAX_LENGTH } from '@toothwallet/domain';
import { Schema } from 'mongoose';

import { baseOptions, NAME_ORDER, optionalText, familyId, requiredText, source } from './fields.js';

export const clinicSchema: Schema = new Schema(
  {
    familyId,
    name: requiredText(MAX_LENGTH.name),
    address: optionalText(MAX_LENGTH.address),
    phone: optionalText(MAX_LENGTH.phone),
    notes: optionalText(MAX_LENGTH.notes),
    source,
  },
  { ...baseOptions, collection: 'clinics', timestamps: true },
);

// List by name. Without the collation of the query, MongoDB would sort in memory.
clinicSchema.index({ familyId: 1, name: 1, _id: 1 }, { collation: NAME_ORDER });
