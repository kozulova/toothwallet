import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Segmented } from '@/components/segmented';
import { sortTotals } from '@/lib/format';
import { useSettings } from '@/lib/settings';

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
        <Segmented
          label={t('expenses.currency')}
          options={sorted.map((currency) => ({ value: currency, label: currency }))}
          value={current}
          onValueChange={onChoose}
        />
      )}
      {children(current)}
    </>
  );
}
