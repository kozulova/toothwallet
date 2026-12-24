import type { DashboardQuery } from '@toothwallet/shared';
import { afterEach, expect, it, vi } from 'vitest';

import { DashboardService } from './dashboard-service.js';

afterEach(() => vi.unstubAllEnvs());

/** The service with an empty database, at a moment in time. */
function setup(now: string) {
  const list = () => Promise.resolve({ items: [], totalItems: 0 });
  const none = () => Promise.resolve([]);
  const totalsByMonth = vi.fn(none);
  const totalsByCurrency = vi.fn(none);
  const repositories = {
    clinics: { list },
    visits: { list },
    expenses: { list, totalsByCurrency, totalsByMember: none, totalsByMonth },
  };
  const views = { visits: none, expenses: none, memberTotals: none };
  const service = new DashboardService(repositories as never, views as never, {
    now: () => new Date(now),
  });
  const get = (query: DashboardQuery = {}) =>
    service.get({ familyId: 'family', source: 'web' }, query);
  return { get, totalsByMonth, totalsByCurrency };
}

it.each([
  ['Pacific/Auckland', '2026-02', '2027-01'],
  ['America/Los_Angeles', '2026-01', '2026-12'],
])("DSH-3: ends the chart in the user's own month, in %s", async (timeZone, first, last) => {
  vi.stubEnv('TZ', timeZone);
  const { get, totalsByMonth, totalsByCurrency } = setup('2026-12-31T18:00:00Z');

  const { monthlySpending, currentYear } = await get();

  const { months } = monthlySpending;
  expect([months.length, months[0], months.at(-1)]).toEqual([12, first, last]);
  expect(totalsByMonth).toHaveBeenCalledWith('family', { from: `${first}-01`, to: `${last}-31` });
  // The year of the user too.
  const year = last.slice(0, 4);
  expect(currentYear.year).toBe(Number(year));
  expect(totalsByCurrency).toHaveBeenCalledWith('family', {
    from: `${year}-01-01`,
    to: `${year}-12-31`,
  });
});

it.each<[string, { from?: string; to?: string }, string, string, number]>([
  ['a whole year', { from: '2025-01-01', to: '2025-12-31' }, '2025-01', '2025-12', 12],
  ['a year that is not over', { from: '2026-01-01', to: '2026-12-31' }, '2026-01', '2026-06', 6],
  ['a few days', { from: '2026-02-10', to: '2026-03-05' }, '2026-02', '2026-03', 2],
  ['more than fits', { from: '2010-01-01' }, '2025-07', '2026-06', 12],
  ['only an end', { to: '2024-05-31' }, '2023-06', '2024-05', 12],
  ['the future', { from: '2027-01-01' }, '2026-06', '2026-06', 1],
])('FAM-14: the chart shows %s', async (_, period, first, last, count) => {
  const { get, totalsByMonth } = setup('2026-06-15T12:00:00Z');

  const { months } = (await get(period)).monthlySpending;

  expect([months[0], months.at(-1), months.length]).toEqual([first, last, count]);
  const [, filter] = totalsByMonth.mock.calls[0] as unknown as [string, DashboardQuery];
  // Never days outside the period, also not in its first and last month.
  expect(filter.from! >= (period.from ?? '')).toBe(true);
  expect(filter.to! <= (period.to ?? '9')).toBe(true);
});
