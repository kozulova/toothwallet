import * as z from 'zod';

import { expenseSchema, monthlyTotalsSchema } from './expenses.js';
import {
  calendarDateSchema,
  currencyTotalSchema,
  dateRangeFields,
  isOrderedRange,
  memberFilterSchema,
  memberTotalSchema,
  ORDERED_RANGE_ERROR,
} from './fields.js';
import { visitSchema } from './visits.js';

export const dashboardQuerySchema = z
  .strictObject({ memberId: memberFilterSchema, ...dateRangeFields })
  .refine(isOrderedRange, ORDERED_RANGE_ERROR);
export type DashboardQuery = z.output<typeof dashboardQuerySchema>;

/** Counts and totals follow the filters, unless the description says otherwise. */
export const dashboardSchema = z.object({
  visitCount: z.int(),
  clinicCount: z.int().describe('All clinics of the family, whatever the filters'),
  totalsByCurrency: z.array(currencyTotalSchema),
  byMember: z
    .array(memberTotalSchema)
    .describe('The same expenses, per family member and currency. Archived members are included'),
  currentYear: z
    .object({ year: z.int(), totalsByCurrency: z.array(currencyTotalSchema) })
    .describe('Expenses paid this year. Follows the filter for a member, but not for a period'),
  recentVisits: z.array(visitSchema).describe('The 5 newest visits'),
  recentExpenses: z.array(expenseSchema).describe('The 5 newest expenses'),
  recentActivity: z
    .array(
      z.discriminatedUnion('type', [
        z.object({ type: z.literal('visit'), date: calendarDateSchema, visit: visitSchema }),
        z.object({ type: z.literal('expense'), date: calendarDateSchema, expense: expenseSchema }),
      ]),
    )
    .describe('The 8 newest visits and expenses without a visit, in one list'),
  monthlySpending: monthlyTotalsSchema.describe(
    'At most 12 months: the last ones of the period, or those until now',
  ),
});
export type DashboardDto = z.infer<typeof dashboardSchema>;
