import { localDate, monthsBefore } from '@toothwallet/domain';
import type { DashboardDto } from '@toothwallet/shared';

import type { RequestContext } from '../context.js';
import type { Clock } from '../ports.js';
import type { Repositories } from '../repositories.js';
import { toMonthlyTotals } from '../support/monthly-totals.js';
import type { RecordViews } from '../support/record-views.js';

const RECENT = 5;
const ACTIVITY = 8;
const MONTHS = 12;

export class DashboardService {
  constructor(
    private readonly repositories: Repositories,
    private readonly views: RecordViews,
    private readonly clock: Clock,
  ) {}

  async get({ ownerId }: RequestContext): Promise<DashboardDto> {
    const { clinics, visits, expenses } = this.repositories;
    // The month on this computer. In UTC, the first or last hours of a month would be in another one.
    const last = localDate(this.clock.now()).slice(0, 'YYYY-MM'.length);
    const first = monthsBefore(last, MONTHS - 1);

    const newestVisits = await visits.list(ownerId, {}, firstPage(ACTIVITY));
    const newestExpenses = await expenses.list(ownerId, {}, firstPage(RECENT));
    const unlinkedExpenses = await expenses.list(
      ownerId,
      { linkedToVisit: false },
      firstPage(ACTIVITY),
    );
    const visitViews = await this.views.visits(ownerId, newestVisits.items);
    const unlinkedViews = await this.views.expenses(ownerId, unlinkedExpenses.items);

    return {
      visitCount: newestVisits.totalItems,
      clinicCount: (await clinics.list(ownerId, {}, firstPage(1))).totalItems,
      totalsByCurrency: await expenses.totalsByCurrency(ownerId, {}),
      recentVisits: visitViews.slice(0, RECENT),
      recentExpenses: await this.views.expenses(ownerId, newestExpenses.items),
      recentActivity: [
        ...visitViews.map((visit) => ({ type: 'visit' as const, date: visit.visitDate, visit })),
        ...unlinkedViews.map((expense) => ({
          type: 'expense' as const,
          date: expense.paymentDate,
          expense,
        })),
      ]
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
        .slice(0, ACTIVITY),
      monthlySpending: toMonthlyTotals(
        await expenses.totalsByMonth(ownerId, { from: `${first}-01`, to: `${last}-31` }),
        { first, last },
      ),
    };
  }
}

const firstPage = (pageSize: number) => ({ page: 1, pageSize });
