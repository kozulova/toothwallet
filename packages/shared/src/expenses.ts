import {
  EXPENSE_CATEGORIES,
  isCurrencyCode,
  isPlainAmount,
  MAX_LENGTH,
  normalizeAmount,
  RECORD_SOURCES,
} from '@toothwallet/domain';
import * as z from 'zod';

import {
  amountSchema,
  booleanParameterSchema,
  calendarDateSchema,
  clinicReferenceSchema,
  currencySchema,
  currencyTotalSchema,
  dateRangeFields,
  fails,
  idSchema,
  isOrderedRange,
  memberFilterSchema,
  memberReferenceSchema,
  memberTotalSchema,
  optionalText,
  ORDERED_RANGE_ERROR,
  pageOf,
  pageQueryFields,
  REQUIRED_MEMBER_ERROR,
  timestampSchema,
} from './fields.js';

const expenseFields = z.strictObject({
  familyMemberId: idSchema
    .optional()
    .describe("Required without a visit. Otherwise it is the visit's family member"),
  paymentDate: calendarDateSchema,
  amount: amountSchema.refine(
    isPlainAmount,
    fails('INVALID_AMOUNT', 'Must be one exact amount, such as "120.50".'),
  ),
  currency: currencySchema,
  category: z.enum(EXPENSE_CATEGORIES),
  visitId: idSchema.nullable().optional(),
  clinicId: idSchema
    .nullable()
    .optional()
    .describe("Only for an expense without a visit. Otherwise the visit's clinic applies"),
  description: optionalText(MAX_LENGTH.description),
});

export const AMOUNT_MESSAGE = 'Must be above zero, with no more decimals than the currency has.';
export const CLINIC_AND_VISIT_MESSAGE = "Must be empty: the visit's clinic applies.";

const hasOneLink = (expense: { visitId?: string | null; clinicId?: string | null }) =>
  !expense.visitId || !expense.clinicId;

const ONE_LINK_ERROR = { path: ['clinicId'], ...fails('INVALID_VALUE', CLINIC_AND_VISIT_MESSAGE) };

const hasValidAmount = ({ amount, currency }: { amount: string; currency: string }) =>
  // An unknown currency has its own error.
  !isCurrencyCode(currency) || normalizeAmount(amount, currency) !== undefined;

const AMOUNT_ERROR = {
  path: ['amount'],
  ...fails('INVALID_AMOUNT', AMOUNT_MESSAGE),
  // Also checked while other fields are missing, so a wrong amount is never overlooked.
  when: ({ value }: { value: unknown }) => {
    const { amount, currency } = (value ?? {}) as Record<string, unknown>;
    return typeof amount === 'string' && isPlainAmount(amount) && typeof currency === 'string';
  },
};

/** Without the rule about the member, whom an agent may not know yet. */
export const expenseDraftFields = expenseFields
  .refine(hasValidAmount, AMOUNT_ERROR)
  .refine(hasOneLink, ONE_LINK_ERROR);

export const createExpenseSchema = expenseDraftFields.refine(
  ({ familyMemberId, visitId }) => Boolean(familyMemberId ?? visitId),
  REQUIRED_MEMBER_ERROR,
);
export type CreateExpenseInput = z.output<typeof createExpenseSchema>;

/** An expense that is prepared together with its visit, which decides the link, the member and the clinic. */
export const visitExpenseSchema = expenseFields
  .omit({ familyMemberId: true, visitId: true, clinicId: true })
  .extend({ paymentDate: calendarDateSchema.optional().describe('The visit date if left out') })
  .refine(hasValidAmount, AMOUNT_ERROR);
export type VisitExpenseInput = z.output<typeof visitExpenseSchema>;

/** The amount is checked by the application, because it may depend on the stored currency. */
export const updateExpenseSchema = expenseFields.partial().refine(hasOneLink, ONE_LINK_ERROR);
export type UpdateExpenseInput = z.output<typeof updateExpenseSchema>;

const expenseFilterFields = {
  memberId: memberFilterSchema,
  ...dateRangeFields,
  currency: currencySchema.optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  clinicId: idSchema.optional().describe('Clinic of the expense, directly or through its visit'),
  visitId: idSchema.optional(),
  linked: booleanParameterSchema.optional().describe('Whether the expense is linked to a visit'),
};

export const listExpensesQuerySchema = z
  .strictObject({
    ...expenseFilterFields,
    sort: z.enum(['newest', 'oldest']).default('newest').describe('By payment date'),
    ...pageQueryFields,
  })
  .refine(isOrderedRange, ORDERED_RANGE_ERROR);
export type ListExpensesQuery = z.output<typeof listExpensesQuerySchema>;

export const expenseSummaryQuerySchema = z
  .strictObject(expenseFilterFields)
  .refine(isOrderedRange, ORDERED_RANGE_ERROR);
export type ExpenseSummaryQuery = z.output<typeof expenseSummaryQuerySchema>;

export const expenseSchema = z.object({
  id: idSchema,
  member: memberReferenceSchema,
  paymentDate: calendarDateSchema,
  amount: amountSchema,
  currency: z.string(),
  category: z.enum(EXPENSE_CATEGORIES),
  description: z.string().nullable(),
  visit: z.object({ id: idSchema, visitDate: calendarDateSchema }).nullable(),
  clinic: clinicReferenceSchema
    .nullable()
    .describe("The visit's clinic for a linked expense, otherwise its own"),
  attachmentCount: z.int(),
  source: z.enum(RECORD_SOURCES),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export type ExpenseDto = z.infer<typeof expenseSchema>;

export const expensePageSchema = pageOf(expenseSchema);

export const monthlyTotalsSchema = z.object({
  months: z.array(z.string()).describe('YYYY-MM, without gaps'),
  series: z
    .array(z.object({ currency: z.string(), totals: z.array(z.string()) }))
    .describe('One series per currency, with one total per month'),
});
export type MonthlyTotalsDto = z.infer<typeof monthlyTotalsSchema>;

export const expenseSummarySchema = z.object({
  totalsByCurrency: z.array(currencyTotalSchema),
  byCategory: z.array(currencyTotalSchema.extend({ category: z.enum(EXPENSE_CATEGORIES) })),
  byMember: z
    .array(memberTotalSchema)
    .describe('One entry per family member and currency, archived members included'),
  byMonth: monthlyTotalsSchema,
});
export type ExpenseSummaryDto = z.infer<typeof expenseSummarySchema>;
