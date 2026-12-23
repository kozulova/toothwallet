import { SlidersHorizontal, X } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useLabels } from '@/hooks/use-labels';
import { today } from '@/lib/format';

export interface ActiveFilter {
  key: string;
  label: string;
  onRemove: () => void;
}

/** Filters in a row, or behind a button on mobile, with what is active listed below. */
export function FilterBar({
  active,
  onClear,
  children,
}: {
  active: ActiveFilter[];
  onClear: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(false);

  return (
    <div className="mb-6 flex flex-col gap-3">
      <div className="hidden grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] items-end gap-3 md:grid">
        {children}
      </div>
      <Button variant="outline" className="self-start md:hidden" onClick={() => setOpen(true)}>
        <SlidersHorizontal aria-hidden />
        {t('filters.title')}
        {active.length > 0 && ` (${active.length})`}
      </Button>
      <Sheet open={isOpen} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto rounded-t-xl">
          <SheetHeader>
            <SheetTitle>{t('filters.title')}</SheetTitle>
            <SheetDescription className="sr-only">{t('filters.description')}</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4">{children}</div>
          <SheetFooter>
            <Button onClick={() => setOpen(false)}>{t('filters.showResults')}</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      {active.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {active.map(({ key, label, onRemove }) => (
            <button
              key={key}
              type="button"
              onClick={onRemove}
              aria-label={t('filters.remove', { filter: label })}
              className="flex min-h-9 items-center gap-1.5 rounded-md bg-primary-soft px-2.5 text-left text-sm hover:bg-accent"
            >
              {label}
              <X aria-hidden size={14} />
            </button>
          ))}
          <Button variant="ghost" size="sm" className="h-9" onClick={onClear}>
            {t('actions.clearAll')}
          </Button>
        </div>
      )}
    </div>
  );
}

/** A filter with a fixed set of choices. An empty value means "any". */
export function FilterSelect({
  label,
  value,
  onValueChange,
  children,
}: {
  label: string;
  value: string | undefined;
  onValueChange: (value: string) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const id = useId();

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect
        id={id}
        value={value ?? ''}
        onChange={(event) => onValueChange(event.target.value)}
      >
        <option value="">{t('filters.any')}</option>
        {children}
      </NativeSelect>
    </div>
  );
}

const PERIODS = ['thisYear', 'lastYear', 'last12Months'] as const;

function periodRange(period: (typeof PERIODS)[number]): { from: string; to: string } {
  const now = today();
  const year = Number(now.slice(0, 4));
  switch (period) {
    case 'thisYear':
      return { from: `${year}-01-01`, to: `${year}-12-31` };
    case 'lastYear':
      return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` };
    case 'last12Months': {
      const from = `${year - 1}${now.slice(4)}`;
      // 29 February does not exist a year earlier.
      return { from: from.replace(/-02-29$/, '-03-01'), to: now };
    }
  }
}

interface Range {
  from: string | undefined;
  to: string | undefined;
}

export function DateRangeFilter({
  from,
  to,
  onRangeChange,
}: Range & { onRangeChange: (range: Range) => void }) {
  const { t } = useTranslation();
  const id = useId();
  const [isCustom, setCustom] = useState(false);
  const period = PERIODS.find((name) => {
    const range = periodRange(name);
    return range.from === from && range.to === to;
  });
  const showsDates = isCustom || (!period && Boolean(from ?? to));

  function choose(value: string): void {
    setCustom(value === 'custom');
    if (value === 'custom') return;
    const chosen = PERIODS.find((name) => name === value);
    onRangeChange(chosen ? periodRange(chosen) : { from: undefined, to: undefined });
  }

  return (
    <>
      <FilterSelect
        label={t('filters.dates')}
        value={showsDates ? 'custom' : period}
        onValueChange={choose}
      >
        {PERIODS.map((name) => (
          <option key={name} value={name}>
            {t(`filters.periods.${name}`)}
          </option>
        ))}
        <option value="custom">{t('filters.periods.custom')}</option>
      </FilterSelect>
      {showsDates &&
        (['from', 'to'] as const).map((edge) => (
          <div key={edge} className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={`${id}-${edge}`}>{t(`filters.${edge}`)}</Label>
            <Input
              id={`${id}-${edge}`}
              type="date"
              // The other edge limits the choice, so the range cannot be reversed.
              min={edge === 'to' ? from : undefined}
              max={edge === 'from' ? to : undefined}
              value={(edge === 'from' ? from : to) ?? ''}
              onChange={(event) => {
                const next = { from, to, [edge]: event.target.value || undefined };
                if (next.from && next.to && next.from > next.to) return;
                setCustom(true);
                onRangeChange(next);
              }}
            />
          </div>
        ))}
    </>
  );
}

/** Describes the active date range for the list below the filters. */
export function useDateRangeLabel(): (range: Range) => string | undefined {
  const { t } = useTranslation();
  const labels = useLabels();

  return ({ from, to }) => {
    if (from && to) return `${labels.date(from)} – ${labels.date(to)}`;
    if (from) return t('filters.since', { date: labels.date(from) });
    if (to) return t('filters.until', { date: labels.date(to) });
    return undefined;
  };
}
