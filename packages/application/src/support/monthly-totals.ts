import { monthsBetween, zeroAmount } from '@toothwallet/domain';
import type { MonthlyTotalsDto } from '@toothwallet/shared';

interface MonthTotal {
  currency: string;
  month: string;
  total: string;
}

/** Arranges totals for a chart: one series per currency, with zero for months without expenses. */
export function toMonthlyTotals(
  totals: readonly MonthTotal[],
  period?: { first: string; last: string },
): MonthlyTotalsDto {
  const used = totals.map(({ month }) => month).sort();
  const first = period?.first ?? used[0];
  const last = period?.last ?? used.at(-1);
  const months = first && last ? monthsBetween(first, last) : [];
  const currencies = [...new Set(totals.map(({ currency }) => currency))].sort();

  return {
    months,
    series: currencies.map((currency) => ({
      currency,
      totals: months.map(
        (month) =>
          totals.find((entry) => entry.currency === currency && entry.month === month)?.total ??
          zeroAmount(currency),
      ),
    })),
  };
}
