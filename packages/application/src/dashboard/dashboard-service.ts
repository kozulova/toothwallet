import { localDate, monthsBefore } from '@toothwallet/domain';
import type { DashboardDto, DashboardQuery } from '@toothwallet/shared';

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

  async get({ familyId }: RequestContext, filter: DashboardQuery = {}): Promise<DashboardDto> {
    const { clinics, visits, expenses } = this.repositories;
    // The date on this computer. In UTC, the first or last hours of a month would be in another one.
    const today = localDate(this.clock.now());
    const year = today.slice(0, 'YYYY'.length);
    const chart = chartMonths(filter, today);

    const newestVisits = await visits.list(familyId, filter, firstPage(ACTIVITY));
    const newestExpenses = await expenses.list(familyId, filter, firstPage(RECENT));
    const unlinkedExpenses = await expenses.list(
      familyId,
      { ...filter, linkedToVisit: false },
      firstPage(ACTIVITY),
    );
    const visitViews = await this.views.visits(familyId, newestVisits.items);
    const unlinkedViews = await this.views.expenses(familyId, unlinkedExpenses.items);

    return {
      visitCount: newestVisits.totalItems,
      clinicCount: (await clinics.list(familyId, {}, firstPage(1))).totalItems,
      totalsByCurrency: await expenses.totalsByCurrency(familyId, filter),
      byMember: await this.views.memberTotals(
        familyId,
        await expenses.totalsByMember(familyId, filter),
      ),
      currentYear: {
        year: Number(year),
        totalsByCurrency: await expenses.totalsByCurrency(familyId, {
          memberId: filter.memberId,
          from: `${year}-01-01`,
          to: `${year}-12-31`,
        }),
      },
      recentVisits: visitViews.slice(0, RECENT),
      recentExpenses: await this.views.expenses(familyId, newestExpenses.items),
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
        await expenses.totalsByMonth(familyId, {
          memberId: filter.memberId,
          from: latest(filter.from, `${chart.first}-01`),
          to: earliest(filter.to, `${chart.last}-31`),
        }),
        chart,
      ),
    };
  }
}

const firstPage = (pageSize: number) => ({ page: 1, pageSize });

const earliest = (a: string | undefined, b: string): string => (a !== undefined && a < b ? a : b);
const latest = (a: string | undefined, b: string): string => (a !== undefined && a > b ? a : b);

/** The months until now, or until the end of the period, but never more than fit in a chart. */
function chartMonths({ from, to }: DashboardQuery, today: string): { first: string; last: string } {
  const monthOf = (date: string) => date.slice(0, 'YYYY-MM'.length);
  const last = monthOf(earliest(to, today));
  const first = latest(from && monthOf(from), monthsBefore(last, MONTHS - 1));
  return { first: earliest(first, last), last };
}
