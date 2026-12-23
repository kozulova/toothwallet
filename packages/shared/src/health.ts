import * as z from 'zod';

export const healthReportSchema = z.object({
  status: z.enum(['ok', 'unavailable']).describe('"ok" when every dependency is available'),
  version: z.string(),
  database: z.enum(['up', 'down']),
});

export type HealthReport = z.infer<typeof healthReportSchema>;
