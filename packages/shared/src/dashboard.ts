import * as z from 'zod';

import { expenseSchema, monthlyTotalsSchema } from './expenses.js';
import { calendarDateSchema, currencyTotalSchema } from './fields.js';
import { visitSchema } from './visits.js';

export const dashboardSchema = z.object({
  visitCount: z.int(),
  clinicCount: z.int(),
  totalsByCurrency: z.array(currencyTotalSchema).describe('All expenses ever recorded'),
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
  monthlySpending: monthlyTotalsSchema.describe('The last 12 months, including this one'),
});
export type DashboardDto = z.infer<typeof dashboardSchema>;
