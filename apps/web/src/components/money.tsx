import type { CurrencyTotalDto } from '@toothwallet/shared';

import { formatMoney, sortTotals } from '@/lib/format';
import { useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';

/** One exact amount. The only component that formats money. */
export function MoneyText({
  amount,
  currency,
  withCode = true,
  className,
}: {
  amount: string;
  currency: string;
  withCode?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('tabular-nums', className)}>
      {formatMoney(amount, currency, { withCode })}
    </span>
  );
}

/** One line per currency, never added together. The preferred currency comes first. */
export function CurrencyTotals({
  totals,
  max = Infinity,
  className,
}: {
  totals: readonly CurrencyTotalDto[];
  max?: number;
  className?: string;
}) {
  const { currency: preferred } = useSettings();

  return (
    <span className={cn('flex flex-col', className)}>
      {sortTotals(totals, preferred)
        .slice(0, max)
        .map(({ currency, total }) => (
          <MoneyText key={currency} amount={total} currency={currency} />
        ))}
    </span>
  );
}
