import { Schema } from 'mongoose';

import { baseOptions } from './fields.js';

const SHA_256 = /^[0-9a-f]{64}$/;

// The check also stops a raw token from being stored by mistake.
const tokenHash = {
  type: String,
  validate: {
    validator: (value: string | null) => value === null || SHA_256.test(value),
    message: 'must be a SHA-256 hash',
  },
} as const;

export const sessionSchema: Schema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    refreshTokenHash: { ...tokenHash, required: true },
    previousTokenHash: { ...tokenHash, default: null },
    rotatedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
  },
  { ...baseOptions, collection: 'sessions', timestamps: true },
);

sessionSchema.index({ userId: 1 });
// MongoDB deletes a session once expiresAt has passed. This can take a minute or more.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
