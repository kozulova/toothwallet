import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { sortTotals } from '@/lib/format';
import { useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';

/**
 * Shows something for one currency at a time, because amounts in different currencies cannot be
 * compared. Starts with the preferred currency. The buttons appear when there is a choice.
 */
export function CurrencySwitch({
  currencies,
  chosen,
  onChoose,
  children,
}: {
  currencies: readonly string[];
  chosen: string | undefined;
  onChoose: (currency: string) => void;
  children: (currency: string) => ReactNode;
}) {
  const { t } = useTranslation();
  const { currency: preferred } = useSettings();
  const sorted = sortTotals(
    currencies.map((currency) => ({ currency })),
    preferred,
  ).map(({ currency }) => currency);
  const current = chosen && currencies.includes(chosen) ? chosen : sorted[0];
  if (!current) return null;

  return (
    <>
      {sorted.length > 1 && (
        <div
          role="group"
          aria-label={t('expenses.currency')}
          className="flex w-fit max-w-full flex-wrap gap-1 rounded-md bg-accent p-1"
        >
          {sorted.map((currency) => (
            <button
              key={currency}
              type="button"
              aria-pressed={currency === current}
              onClick={() => onChoose(currency)}
              className={cn(
                'min-h-9 min-w-14 rounded-sm px-3 text-sm',
                currency === current && 'bg-background font-semibold',
              )}
            >
              {currency}
            </button>
          ))}
        </div>
      )}
      {children(current)}
    </>
  );
}
