import { CURRENCY_CODES } from '@toothwallet/domain';
import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';

import { Combobox } from '@/components/combobox';
import type { ControlProps } from '@/components/form';
import { currencyName } from '@/lib/format';
import { useSettings } from '@/lib/settings';

import { useExpenseSummary } from './api';

interface CurrencyComboboxProps extends Partial<ControlProps> {
  value: string;
  onValueChange: (currency: string) => void;
  onBlur?: () => void;
  ref?: Ref<HTMLButtonElement>;
}

/** The preferred currency first, then others in use, then all of them. */
export function CurrencyCombobox(props: CurrencyComboboxProps) {
  const { t } = useTranslation();
  const { currency: preferred } = useSettings();
  const used = useExpenseSummary().data?.totalsByCurrency.map(({ currency }) => currency) ?? [];
  const suggested = [...new Set([preferred, ...used])];
  const option = (code: string) => ({
    value: code,
    label: `${code}, ${currencyName(code)}`,
  });

  return (
    <Combobox
      {...props}
      searchLabel={t('currencies.search')}
      groups={[
        { heading: t('currencies.suggested'), options: suggested.map(option) },
        {
          heading: t('currencies.all'),
          options: CURRENCY_CODES.filter((code) => !suggested.includes(code)).map(option),
        },
      ]}
    />
  );
}
