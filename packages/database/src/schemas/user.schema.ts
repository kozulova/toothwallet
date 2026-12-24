import {
  IDENTITY_PROVIDERS,
  MAX_EMAIL_LENGTH,
  MAX_LENGTH,
  normalizeEmail,
} from '@toothwallet/domain';
import { Schema } from 'mongoose';

import { baseOptions, oneOf, optionalText, requiredText } from './fields.js';

const identitySchema = new Schema(
  {
    provider: { type: String, enum: oneOf(IDENTITY_PROVIDERS), required: true },
    providerId: requiredText(255),
  },
  { strict: 'throw', _id: false },
);

/** Holds what Google said about a person. Google's tokens are never stored. */
export const userSchema: Schema = new Schema(
  {
    email: requiredText(MAX_EMAIL_LENGTH),
    emailNormalized: {
      type: String,
      required: true,
      validate: {
        validator: function (this: { email: string }, value: string) {
          return value === normalizeEmail(this.email);
        },
        message: 'must be the normalized email address',
      },
    },
    name: optionalText(MAX_LENGTH.name),
    avatarUrl: {
      type: String,
      default: null,
      validate: {
        validator: (url: string | null) => url === null || /^https:\/\/\S{1,2000}$/.test(url),
        message: 'must be an https address',
      },
    },
    identities: {
      type: [identitySchema],
      validate: {
        // Several identities would need a way to link them safely. That is not part of the MVP.
        validator: (identities: unknown[]) => identities.length === 1,
        message: 'must contain exactly one identity',
      },
    },
    isActive: { type: Boolean, default: true, required: true },
  },
  { ...baseOptions, collection: 'users', timestamps: true },
);

userSchema.index({ emailNormalized: 1 }, { unique: true });
userSchema.index({ 'identities.provider': 1, 'identities.providerId': 1 }, { unique: true });
