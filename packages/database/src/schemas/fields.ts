import { isCalendarDate, RECORD_SOURCES } from '@toothwallet/domain';
import { Schema } from 'mongoose';

/** Options every collection uses. */
export const baseOptions = {
  // Unknown fields are errors, both when writing and when querying.
  strict: 'throw',
  strictQuery: 'throw',
  versionKey: false,
} as const;

/** Sorts names like a person would: letter case and accents do not matter. */
export const NAME_ORDER = { locale: 'en', strength: 1 } as const;

/** `values` as Mongoose expects them for an enum. */
export const oneOf = <const T extends string>(values: readonly T[]) => [...values];

// Messages name the rule but never the value, because values can be medical or personal data.

export const familyId = { type: Schema.Types.ObjectId, required: true, immutable: true } as const;

/** Whose treatment it is about. Can be corrected later. */
export const familyMemberId = { type: Schema.Types.ObjectId, required: true } as const;

export const source = {
  type: String,
  enum: oneOf(RECORD_SOURCES),
  required: true,
  immutable: true,
} as const;

export const optionalReference = { type: Schema.Types.ObjectId, default: null } as const;

/**
 * Counts characters like the schemas in `shared`. Mongoose's own `maxlength` counts an emoji as two,
 * so it would refuse text that already passed.
 */
const atMost = (max: number) => ({
  validator: (text: string | null) => text === null || [...text].length <= max,
  message: `must have at most ${max} characters`,
});

export const requiredText = (max: number) =>
  ({ type: String, required: true, trim: true, validate: atMost(max) }) as const;

/** Trimmed text. Empty text is stored as null. */
export const optionalText = (max: number) =>
  ({
    type: String,
    default: null,
    validate: atMost(max),
    set: (value: unknown) => (typeof value === 'string' ? value.trim() || null : value),
  }) as const;

const DATE_MESSAGE = 'must be a real date from 1900 onwards';

export const calendarDate = {
  type: String,
  required: true,
  validate: { validator: isCalendarDate, message: DATE_MESSAGE },
} as const;

export const optionalCalendarDate = {
  type: String,
  default: null,
  validate: {
    validator: (date: string | null) => date === null || isCalendarDate(date),
    message: DATE_MESSAGE,
  },
} as const;
