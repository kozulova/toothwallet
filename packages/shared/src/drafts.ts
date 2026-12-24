import {
  DRAFT_STATUSES,
  EXPENSE_CATEGORIES,
  MAX_EXPENSES_PER_DRAFT,
  MAX_LENGTH,
  TREATMENT_TYPES,
} from '@toothwallet/domain';
import * as z from 'zod';

import { clinicSchema, createClinicSchema } from './clinics.js';
import { expenseDraftFields, expenseSchema, visitExpenseSchema } from './expenses.js';
import {
  calendarDateSchema,
  clinicReferenceSchema,
  fails,
  idSchema,
  requiredText,
  timestampSchema,
} from './fields.js';
import { createVisitSchema, dentistSchema, visitDetailSchema } from './visits.js';

// What an agent sends. Built from the schemas of the REST API, so the rules are the same.

const isObject = ({ value }: { value: unknown }) => typeof value === 'object' && value !== null;

const countSet = (...values: unknown[]) => values.filter(Boolean).length;

const clinicNameField = requiredText(MAX_LENGTH.name)
  .optional()
  .describe('Name of an existing clinic, if its ID is not known. Never creates a clinic');

const memberFields = {
  familyMemberId: idSchema.optional().describe('Who was treated. From list_family_members'),
  memberName: requiredText(MAX_LENGTH.name)
    .optional()
    .describe('Name of a family member, if the ID is not known'),
};

const hasOneMember = (input: {
  familyMemberId?: string | undefined;
  memberName?: string | undefined;
}) => countSet(input.familyMemberId, input.memberName) <= 1;

const ONE_MEMBER_ERROR = {
  path: ['memberName'],
  ...fails('INVALID_VALUE', 'Use only one of familyMemberId and memberName.'),
  when: isObject,
};

const replacesDraftId = idSchema
  .optional()
  .describe('The draft that this one corrects. It is cancelled');

const ONE_CLINIC_ERROR = {
  path: ['clinicName'],
  ...fails('INVALID_VALUE', 'Use only one of clinicId, clinicName and newClinic.'),
  when: isObject,
};

export const prepareVisitSchema = createVisitSchema
  .extend({
    ...memberFields,
    clinicName: clinicNameField,
    newClinic: createClinicSchema
      .optional()
      .describe('A clinic to create with the visit. Only if the user said that it is new'),
    expenses: z
      .array(visitExpenseSchema)
      .max(MAX_EXPENSES_PER_DRAFT)
      .optional()
      .describe('Payments for this visit. Only exact amounts that the user stated'),
    replacesDraftId,
  })
  .refine(
    ({ clinicId, clinicName, newClinic }) => countSet(clinicId, clinicName, newClinic) <= 1,
    ONE_CLINIC_ERROR,
  )
  .refine(hasOneMember, ONE_MEMBER_ERROR);
export type PrepareVisitInput = z.output<typeof prepareVisitSchema>;

export const prepareExpenseSchema = expenseDraftFields
  .safeExtend({ ...memberFields, clinicName: clinicNameField, replacesDraftId })
  .refine(({ visitId, clinicId, clinicName }) => countSet(visitId ?? clinicId, clinicName) <= 1, {
    path: ['clinicName'],
    ...fails('INVALID_VALUE', 'Must be empty if there is a visitId or clinicId.'),
    when: isObject,
  })
  .refine(hasOneMember, ONE_MEMBER_ERROR);
export type PrepareExpenseInput = z.output<typeof prepareExpenseSchema>;

export const prepareClinicSchema = createClinicSchema.extend({ replacesDraftId });
export type PrepareClinicInput = z.output<typeof prepareClinicSchema>;

// What is stored in a complete draft. Checked again when the draft is confirmed.

export const visitDraftSchema = z.strictObject({
  visit: createVisitSchema,
  newClinic: createClinicSchema.nullish(),
  expenses: z.array(visitExpenseSchema),
});
export type VisitDraft = z.output<typeof visitDraftSchema>;

// What the agent gets back

export const DRAFT_WARNING_CODES = [
  'MEMBER_UNCLEAR',
  'MEMBER_NOT_FOUND',
  'CLINIC_NOT_FOUND',
  'CLINIC_AMBIGUOUS',
  'SIMILAR_CLINIC',
  'NO_TREATMENTS',
  'POSSIBLE_DUPLICATE_VISIT',
  'POSSIBLE_DUPLICATE_EXPENSE',
] as const;

export const draftWarningSchema = z.object({
  code: z.enum(DRAFT_WARNING_CODES),
  message: z.string(),
  related: z.array(clinicReferenceSchema).describe('Existing records that the warning is about'),
});
export type DraftWarning = z.infer<typeof draftWarningSchema>;

const previewMemberSchema = z
  .object({ id: idSchema, name: z.string() })
  .nullable()
  .describe('Whom the record is about');

const previewClinicSchema = z.object({
  id: idSchema.nullable(),
  name: z.string(),
  isNew: z.boolean().describe('Whether confirming creates this clinic'),
});

const previewExpenseSchema = z.object({
  paymentDate: calendarDateSchema.nullable(),
  amount: z.string().nullable(),
  currency: z.string().nullable(),
  category: z.enum(EXPENSE_CATEGORIES).nullable(),
  description: z.string().nullable(),
});
export type PreviewExpense = z.infer<typeof previewExpenseSchema>;

/** Exactly what confirming saves. Null means that nothing was given. */
export const draftPreviewSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('visit'),
    member: previewMemberSchema,
    visitDate: calendarDateSchema.nullable(),
    clinic: previewClinicSchema.nullable(),
    dentist: dentistSchema.nullable(),
    treatments: z.array(
      z.object({
        type: z.enum(TREATMENT_TYPES).nullable(),
        description: z.string().nullable(),
        teeth: z.array(z.object({ toothNumber: z.int(), name: z.string() })),
      }),
    ),
    notes: z.string().nullable(),
    expenses: z.array(previewExpenseSchema),
  }),
  previewExpenseSchema.extend({
    type: z.literal('expense'),
    member: previewMemberSchema,
    visit: z.object({ id: idSchema, visitDate: calendarDateSchema }).nullable(),
    clinic: previewClinicSchema.nullable(),
  }),
  z.object({
    type: z.literal('clinic'),
    name: z.string().nullable(),
    address: z.string().nullable(),
    phone: z.string().nullable(),
    notes: z.string().nullable(),
  }),
]);
export type DraftPreview = z.infer<typeof draftPreviewSchema>;

export const draftSchema = z.object({
  draftId: idSchema,
  status: z.enum(DRAFT_STATUSES),
  expiresAt: timestampSchema,
  missingFields: z
    .array(z.string())
    .describe('Ask the user for these. The draft cannot be confirmed while there are any'),
  warnings: z.array(draftWarningSchema).describe('Tell the user about every one'),
  preview: draftPreviewSchema,
});
export type DraftDto = z.infer<typeof draftSchema>;

export const confirmedDraftSchema = z.object({
  draftId: idSchema,
  status: z.literal('confirmed'),
  alreadyConfirmed: z.boolean().describe('Whether an earlier call had already saved it'),
  visit: visitDetailSchema.nullable(),
  expense: expenseSchema.nullable(),
  clinic: clinicSchema.nullable().describe('Only if a clinic was created'),
});
export type ConfirmedDraftDto = z.infer<typeof confirmedDraftSchema>;
