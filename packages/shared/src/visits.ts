import {
  MAX_LENGTH,
  MAX_TREATMENTS_PER_VISIT,
  RECORD_SOURCES,
  TOOTH_SYSTEM,
  TREATMENT_TYPES,
} from '@toothwallet/domain';
import * as z from 'zod';

import { attachmentSchema } from './attachments.js';
import { expenseSchema } from './expenses.js';
import {
  calendarDateSchema,
  clinicReferenceSchema,
  currencyTotalSchema,
  dateRangeFields,
  fails,
  idSchema,
  isOrderedRange,
  memberFilterSchema,
  memberReferenceSchema,
  optionalText,
  ORDERED_RANGE_ERROR,
  pageOf,
  pageQueryFields,
  requiredText,
  timestampSchema,
  toothNumberParameterSchema,
  toothNumberSchema,
} from './fields.js';

const treatmentFields = z.strictObject({
  type: z.enum(TREATMENT_TYPES),
  description: optionalText(MAX_LENGTH.description).describe('Required when the type is "other"'),
  toothNumbers: z
    .array(toothNumberSchema)
    .refine(
      (teeth) => new Set(teeth).size === teeth.length,
      fails('INVALID_TOOTH', 'Must not repeat a tooth.'),
    )
    .optional()
    .describe('FDI numbers. Empty if no tooth applies or it is unknown'),
  toothSystem: z.literal(TOOTH_SYSTEM).optional(),
});

const isDescribed = (treatment: { type: string; description?: string | null | undefined }) =>
  treatment.type !== 'other' || Boolean(treatment.description);

const DESCRIPTION_ERROR = {
  path: ['description'],
  ...fails('REQUIRED', 'Describe the treatment.'),
};

const visitFields = z.strictObject({
  familyMemberId: idSchema.describe('The family member who was treated'),
  visitDate: calendarDateSchema,
  clinicId: idSchema.nullable().optional(),
  dentist: z
    .strictObject({
      name: requiredText(MAX_LENGTH.name),
      specialty: optionalText(MAX_LENGTH.name),
    })
    .nullable()
    .optional(),
  treatments: z
    .array(treatmentFields.refine(isDescribed, DESCRIPTION_ERROR))
    .max(MAX_TREATMENTS_PER_VISIT)
    .optional(),
  notes: optionalText(MAX_LENGTH.notes),
});

export const createVisitSchema = visitFields;
export type CreateVisitInput = z.output<typeof createVisitSchema>;

export const updateVisitSchema = visitFields.partial().extend({
  familyMemberId: idSchema
    .optional()
    .describe('Moves the visit with its expenses and files to this family member'),
  treatments: z
    .array(
      treatmentFields
        .extend({ id: idSchema.optional().describe('Keeps an existing treatment') })
        .refine(isDescribed, DESCRIPTION_ERROR),
    )
    .max(MAX_TREATMENTS_PER_VISIT)
    .optional()
    .describe('Replaces all treatments. Existing ones that are left out are removed'),
});
export type UpdateVisitInput = z.output<typeof updateVisitSchema>;

export const listVisitsQuerySchema = z
  .strictObject({
    memberId: memberFilterSchema,
    ...dateRangeFields,
    clinicId: idSchema.optional(),
    treatmentType: z.enum(TREATMENT_TYPES).optional(),
    toothNumber: toothNumberParameterSchema
      .optional()
      .describe('Together with treatmentType, one treatment must match both'),
    sort: z.enum(['newest', 'oldest']).default('newest').describe('By visit date'),
    ...pageQueryFields,
  })
  .refine(isOrderedRange, ORDERED_RANGE_ERROR);
export type ListVisitsQuery = z.output<typeof listVisitsQuerySchema>;

export const dentistSchema = z.object({ name: z.string(), specialty: z.string().nullable() });

export const treatmentSchema = z.object({
  id: idSchema,
  type: z.enum(TREATMENT_TYPES),
  description: z.string().nullable(),
  toothNumbers: z.array(z.int()),
  toothSystem: z.literal(TOOTH_SYSTEM),
});
export type TreatmentDto = z.infer<typeof treatmentSchema>;

export const visitSchema = z.object({
  id: idSchema,
  member: memberReferenceSchema,
  visitDate: calendarDateSchema,
  clinic: clinicReferenceSchema.nullable(),
  dentist: dentistSchema.nullable(),
  treatments: z.array(treatmentSchema),
  notes: z.string().nullable(),
  totalsByCurrency: z.array(currencyTotalSchema),
  expenseCount: z.int(),
  attachmentCount: z.int().describe('Files of the visit and of its expenses'),
  source: z.enum(RECORD_SOURCES),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export type VisitDto = z.infer<typeof visitSchema>;

export const visitPageSchema = pageOf(visitSchema);

export const visitDetailSchema = visitSchema.extend({
  clinic: clinicReferenceSchema
    .extend({ address: z.string().nullable(), phone: z.string().nullable() })
    .nullable(),
  expenses: z.array(expenseSchema),
  attachments: z.array(attachmentSchema).describe('Files of the visit and of its expenses'),
});
export type VisitDetailDto = z.infer<typeof visitDetailSchema>;

// Dentists

export const listDentistsQuerySchema = z.strictObject({
  search: z.string().trim().max(MAX_LENGTH.name).optional().describe('Part of the name'),
});
export type ListDentistsQuery = z.output<typeof listDentistsQuerySchema>;

export const dentistListSchema = z.object({
  items: z.array(dentistSchema.extend({ visitCount: z.int() })),
});
export type DentistListDto = z.infer<typeof dentistListSchema>;

// Teeth

export const toothOverviewSchema = z.object({
  items: z.array(
    z.object({
      toothNumber: z.int(),
      name: z.string(),
      treatmentCount: z.int(),
      lastTreatedOn: calendarDateSchema,
    }),
  ),
});
export type ToothOverviewDto = z.infer<typeof toothOverviewSchema>;

/** Teeth of different people are never mixed. */
const toothMemberId = idSchema.describe('The family member, who may be archived');

export const toothOverviewQuerySchema = z.strictObject({ memberId: toothMemberId });
export type ToothOverviewQuery = z.output<typeof toothOverviewQuerySchema>;

export const toothHistoryQuerySchema = z.strictObject({
  memberId: toothMemberId,
  ...pageQueryFields,
});
export type ToothHistoryQuery = z.output<typeof toothHistoryQuerySchema>;

export const toothHistorySchema = pageOf(
  z.object({
    visitId: idSchema,
    visitDate: calendarDateSchema,
    clinic: clinicReferenceSchema.nullable(),
    dentist: dentistSchema.nullable(),
    treatments: z.array(treatmentSchema),
  }),
).extend({ toothNumber: z.int(), name: z.string() });
export type ToothHistoryDto = z.infer<typeof toothHistorySchema>;
