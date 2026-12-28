import { LANGUAGES } from '@toothwallet/domain';
import { PRODUCT } from '@toothwallet/shared';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';

import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { AccountSetting } from '@/features/auth/account-setting';
import { CurrencyCombobox } from '@/features/expenses/currency-combobox';
import { formatDate, today } from '@/lib/format';
import { DATE_FORMATS, THEMES, updateSettings, useSettings } from '@/lib/settings';

export function Component() {
  const { t } = useTranslation();
  const settings = useSettings();
  const currencyId = useId();

  return (
    <div className="w-full max-w-xl">
      <PageHeader title={t('sections.settings.title')} />
      <div className="flex flex-col divide-y divide-border">
        <Setting title={t('auth.account')}>
          <AccountSetting />
        </Setting>
        <Setting title={t('settings.language')}>
          <Choices
            label={t('settings.language')}
            value={settings.language}
            options={LANGUAGES.map((value) => ({ value, label: t(`settings.languages.${value}`) }))}
            onChange={(language) => updateSettings({ language })}
          />
        </Setting>
        <Setting title={t('settings.currency')} help={t('settings.currencyHelp')}>
          <div className="max-w-sm">
            <Label htmlFor={currencyId} className="sr-only">
              {t('settings.currency')}
            </Label>
            <CurrencyCombobox
              id={currencyId}
              value={settings.currency}
              onValueChange={(currency) => updateSettings({ currency })}
            />
          </div>
        </Setting>
        <Setting title={t('settings.dateFormat')}>
          <Choices
            label={t('settings.dateFormat')}
            value={settings.dateFormat}
            options={DATE_FORMATS.map((value) => ({ value, label: formatDate(today(), value) }))}
            onChange={(dateFormat) => updateSettings({ dateFormat })}
          />
        </Setting>
        <Setting title={t('settings.theme')}>
          <Choices
            label={t('settings.theme')}
            value={settings.theme}
            options={THEMES.map((value) => ({ value, label: t(`settings.themes.${value}`) }))}
            onChange={(theme) => updateSettings({ theme })}
          />
        </Setting>
        <Setting title={t('exports.title')} help={t('exports.help')}>
          <Button asChild variant="outline">
            <Link to="/settings/export">{t('exports.open')}</Link>
          </Button>
        </Setting>
        <Setting title={t('settings.about')}>
          <p>{t('app.tagline')}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            {t('settings.version', { version: PRODUCT.version })}
          </p>
          <p className="text-sm text-muted-foreground">{t('settings.noAdvice')}</p>
        </Setting>
      </div>
      <Outlet />
    </div>
  );
}

function Setting({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <section className="py-6 first:pt-0">
      <h2 className="text-lg font-semibold">{title}</h2>
      {help && <p className="mt-1 text-sm text-muted-foreground">{help}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Choices<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: Value;
  options: { value: Value; label: string }[];
  onChange: (value: Value) => void;
}) {
  const id = useId();
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onValueChange={(next) => onChange(next as Value)}
      className="gap-0"
    >
      {options.map((option) => (
        <div key={option.value} className="flex items-center gap-3">
          <RadioGroupItem value={option.value} id={`${id}-${option.value}`} />
          <Label
            htmlFor={`${id}-${option.value}`}
            className="flex min-h-11 grow items-center text-base font-normal"
          >
            {option.label}
          </Label>
        </div>
      ))}
    </RadioGroup>
  );
}
