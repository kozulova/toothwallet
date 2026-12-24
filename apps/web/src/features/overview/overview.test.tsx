import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { child, emptyDashboard, family, owner, reference } from '@/testing/mock-data';
import { renderApp } from '@/testing/render-app';

const eur = (total: string) => ({ currency: 'EUR', total, count: 1 });
const jpy = { currency: 'JPY', total: '1200', count: 1 };
const dashboard = {
  ...emptyDashboard,
  visitCount: 2,
  totalsByCurrency: [eur('100.30'), jpy],
  byMember: [
    { member: reference(owner), ...eur('0.30') },
    { member: reference(child), ...eur('100.00') },
    { member: reference(child), ...jpy },
  ],
  currentYear: { year: 2026, totalsByCurrency: [eur('0.30')] },
};
const FAMILY = { 'GET /families/me': family, 'GET /dashboard': dashboard };
const card = async (name: RegExp) => screen.findByRole('link', { name });

describe('family overview', () => {
  it('FAM-14: shows the family, the current year and each person, per currency', async () => {
    renderApp('/', FAMILY);
    expect((await card(/^Total spent/)).textContent).toBe('Total spent€100.30 EUR¥1,200 JPY');
    const year = await card(/^Spent in 2026/);
    expect(year.textContent).toBe('Spent in 2026€0.30 EUR');
    expect(year.getAttribute('href')).toBe('/expenses?from=2026-01-01&to=2026-12-31');

    const people = within(await screen.findByRole('region', { name: 'Spending by person' }));
    const rows = people.getAllByRole('link');
    expect(rows.map(({ textContent }) => textContent)).toEqual([
      'Ann Example€0.30 EUR',
      'Tom Example€100.00 EUR¥1,200 JPY',
    ]);
    expect(rows[1]?.getAttribute('href')).toBe(`/expenses?memberId=${child.id}`);
  });

  it('limits everything to one person, and takes the filter along', async () => {
    const { user } = renderApp('/', FAMILY);
    await user.selectOptions(await screen.findByLabelText('Family member'), 'Tom Example');

    expect(window.location.search).toBe(`?memberId=${child.id}`);
    expect((await card(/^Total for these filters/)).getAttribute('href')).toBe(
      `/expenses?memberId=${child.id}`,
    );
    expect((await card(/^Dental visits/)).getAttribute('href')).toBe(
      `/history?memberId=${child.id}`,
    );
    expect(screen.queryByRole('region', { name: 'Spending by person' })).toBeNull();
  });

  it('leaves out the current year next to a period, and keeps the period in links', async () => {
    renderApp('/?from=2025-01-01&to=2025-12-31', FAMILY);
    expect(await card(/^Total for these filters/)).toBeTruthy();
    expect(screen.queryByText('Spent in 2026')).toBeNull();
    const main = within(screen.getByRole('main'));
    const row = await main.findByRole('link', { name: /^Ann Example/ });
    expect(row.getAttribute('href')).toBe(
      `/expenses?from=2025-01-01&to=2025-12-31&memberId=${owner.id}`,
    );
  });

  it('explains filters without a result instead of welcoming a new user', async () => {
    const { user } = renderApp('/?from=2001-01-01', {
      ...FAMILY,
      'GET /dashboard': emptyDashboard,
    });
    expect(await screen.findByText('Nothing is recorded for these filters.')).toBeTruthy();
    expect(screen.queryByText('Welcome to Toothwallet')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(await screen.findByText('Welcome to Toothwallet')).toBeTruthy();
  });

  it('does not list people while there is only one', async () => {
    renderApp('/', { 'GET /dashboard': dashboard });
    expect(await card(/^Total spent/)).toBeTruthy();
    expect(screen.queryByText('Spending by person')).toBeNull();
    expect(screen.queryByLabelText('Family member')).toBeNull();
  });
});
