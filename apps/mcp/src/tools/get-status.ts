import { localDate } from '@toothwallet/domain';
import type { HealthService } from '@toothwallet/application';
import { calendarDateSchema, healthReportSchema } from '@toothwallet/shared';
import * as z from 'zod';

import type { ToolRegistry } from '../tool-registry.js';

const statusSchema = healthReportSchema.extend({
  today: calendarDateSchema.describe("The date on the user's computer"),
  timeZone: z.string(),
});

/** This server runs on the user's computer, so its clock is the user's. An agent's may not be. */
function localToday(now: Date) {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return { today: localDate(now), timeZone };
}

export function registerGetStatus(tools: ToolRegistry, health: HealthService): void {
  tools.add({
    name: 'get_status',
    title: 'Check Toothwallet status',
    description:
      'Reports whether Toothwallet and its local database are available. ' +
      'Use it when another Toothwallet tool fails. Also gives the date and time zone of the ' +
      'user\'s computer, to turn words like "yesterday" into a date. Returns no dental data.',
    input: z.strictObject({}),
    output: statusSchema,
    annotations: { readOnlyHint: true, idempotentHint: true },
    run: async () => ({ ...(await health.getHealth()), ...localToday(new Date()) }),
  });
}
