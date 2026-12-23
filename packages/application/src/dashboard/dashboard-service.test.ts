import { afterEach, expect, it, vi } from 'vitest';

import { DashboardService } from './dashboard-service.js';

afterEach(() => vi.unstubAllEnvs());

it.each([
  ['Pacific/Auckland', '2026-02', '2027-01'],
  ['America/Los_Angeles', '2026-01', '2026-12'],
])("DSH-3: ends the chart in the user's own month, in %s", async (timeZone, first, last) => {
  vi.stubEnv('TZ', timeZone);
  const list = () => Promise.resolve({ items: [], totalItems: 0 });
  const totalsByMonth = vi.fn(() => Promise.resolve([]));
  const repositories = {
    clinics: { list },
    visits: { list },
    expenses: { list, totalsByCurrency: () => Promise.resolve([]), totalsByMonth },
  };
  const views = { visits: () => Promise.resolve([]), expenses: () => Promise.resolve([]) };
  const service = new DashboardService(repositories as never, views as never, {
    now: () => new Date('2026-12-31T18:00:00Z'),
  });

  const { months } = (await service.get({ ownerId: 'owner' } as never)).monthlySpending;

  expect([months.length, months[0], months.at(-1)]).toEqual([12, first, last]);
  expect(totalsByMonth).toHaveBeenCalledWith('owner', { from: `${first}-01`, to: `${last}-31` });
});
