import { LANGUAGES, MAX_LENGTH } from '@toothwallet/domain';
import * as z from 'zod';

import {
  booleanParameterSchema,
  calendarDateSchema,
  currencyTotalSchema,
  dateRangeFields,
  idSchema,
  isOrderedRange,
  memberReferenceSchema,
  ORDERED_RANGE_ERROR,
  timestampSchema,
} from './fields.js';
import { attachmentSchema } from './attachments.js';
import { expenseSchema } from './expenses.js';
import { visitDetailSchema } from './visits.js';

export const EXPORT_FORMATS = ['pdf', 'json'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const exportQuerySchema = z
  .strictObject({
    memberId: idSchema.describe('Whose history, also of an archived family member'),
    format: z.enum(EXPORT_FORMATS).default('pdf'),
    name: z
      .string()
      .trim()
      .max(MAX_LENGTH.name)
      .optional()
      .describe(
        'Printed on the PDF instead of the name of the family member. Not stored or logged',
      ),
    language: z
      .enum(LANGUAGES)
      .default('en')
      .describe('Language of the PDF. The JSON is the same in every language'),
    ...dateRangeFields,
    includeExpenses: booleanParameterSchema.default(true),
    includeNotes: booleanParameterSchema.default(false),
  })
  .refine(isOrderedRange, ORDERED_RANGE_ERROR);
export type ExportQuery = z.output<typeof exportQuerySchema>;

const exportedExpenseSchema = expenseSchema.pick({
  paymentDate: true,
  amount: true,
  currency: true,
  category: true,
  description: true,
  clinic: true,
});

const exportedFileSchema = attachmentSchema.pick({ fileName: true, kind: true });

/** Notes and expenses are null when they were not asked for, and empty when there are none. */
export const dentalHistoryExportSchema = z.object({
  product: z.string(),
  member: memberReferenceSchema.pick({ firstName: true, lastName: true }),
  exportedAt: timestampSchema,
  period: z.object({ from: calendarDateSchema.nullable(), to: calendarDateSchema.nullable() }),
  visits: z
    .array(
      visitDetailSchema
        .pick({ visitDate: true, clinic: true, dentist: true, treatments: true, notes: true })
        .extend({
          expenses: z.array(exportedExpenseSchema.omit({ clinic: true })).nullable(),
          files: z.array(exportedFileSchema),
        }),
    )
    .describe('Oldest first'),
  teeth: z
    .array(
      z.object({
        toothNumber: z.int(),
        name: z.string(),
        treatments: z.array(
          visitDetailSchema.shape.treatments.element
            .pick({ type: true, description: true })
            .extend({ visitDate: calendarDateSchema }),
        ),
      }),
    )
    .describe('The same treatments, grouped by tooth'),
  otherExpenses: z
    .array(exportedExpenseSchema.extend({ files: z.array(exportedFileSchema) }))
    .nullable()
    .describe('Expenses without a visit'),
  totalsByCurrency: z.array(currencyTotalSchema).nullable(),
});
export type DentalHistoryExportDto = z.infer<typeof dentalHistoryExportSchema>;
