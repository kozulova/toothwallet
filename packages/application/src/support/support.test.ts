import { DomainError } from '@toothwallet/domain';
import { describe, expect, it } from 'vitest';

import { toMonthlyTotals } from './monthly-totals.js';
import { rejectFutureDate } from './rules.js';

describe('toMonthlyTotals', () => {
  it('fills gaps with zero and keeps currencies apart', () => {
    expect(
      toMonthlyTotals([
        { currency: 'JPY', month: '2026-01', total: '1200' },
        { currency: 'EUR', month: '2025-11', total: '10.50' },
        { currency: 'EUR', month: '2026-01', total: '3.00' },
      ]),
    ).toEqual({
      months: ['2025-11', '2025-12', '2026-01'],
      series: [
        { currency: 'EUR', totals: ['10.50', '0.00', '3.00'] },
        { currency: 'JPY', totals: ['0', '0', '1200'] },
      ],
    });
  });

  it('uses a given period, even without expenses', () => {
    expect(toMonthlyTotals([], { first: '2026-01', last: '2026-02' })).toEqual({
      months: ['2026-01', '2026-02'],
      series: [],
    });
    expect(toMonthlyTotals([])).toEqual({ months: [], series: [] });
  });
});

describe('BR-4: rejectFutureDate', () => {
  const clock = { now: () => new Date('2026-12-31T23:00:00Z') };

  it('allows tomorrow in UTC, which can be today for the user', () => {
    expect(() => rejectFutureDate('visitDate', '2027-01-01', clock)).not.toThrow();
    expect(() => rejectFutureDate('visitDate', undefined, clock)).not.toThrow();
  });

  it('rejects anything later', () => {
    expect(() => rejectFutureDate('visitDate', '2027-01-02', clock)).toThrow(DomainError);
  });
});
