import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { NAVIGATION_ITEMS } from '@/components/layout/navigation-items';
import { Logo } from '@/components/logo';
import { cn } from '@/lib/utils';

import { COLORS, PEOPLE, type Person, totalOf, treatmentsOf, price } from './demo-data';
import { Initial, MonthBars, TreatmentRow } from './mock-parts';
import { Portrait } from './portrait';

const SHOWN_TREATMENTS = 4;

/**
 * A small Toothwallet to try, with the example family looking over its edge. Choosing someone
 * filters everything below, as in the real overview.
 */
export function TryOverview() {
  const { t } = useTranslation();
  const [person, setPerson] = useState<Person>();
  const name = person ? t(`landing.demo.people.${person}`) : t('landing.demo.everyone');

  return (
    <section aria-label={t('landing.demo.label')} className="mx-auto w-full max-w-5xl">
      <div aria-hidden className="flex justify-center gap-1 overflow-hidden px-6 sm:gap-5 md:gap-8">
        {PEOPLE.map((one) => (
          <Portrait
            key={one}
            person={one}
            className={cn(
              'w-1/4 max-w-36 translate-y-[16%] transition-transform duration-500 ease-out',
              person && (one === person ? 'translate-y-[2%]' : 'translate-y-[46%]'),
            )}
          />
        ))}
      </div>
      <div className="relative flex overflow-hidden rounded-2xl border bg-background text-left shadow-window">
        <div aria-hidden className="hidden w-48 shrink-0 flex-col gap-6 bg-card p-4 pt-5 lg:flex">
          <Logo className="px-2 text-base" />
          <ul className="flex flex-col gap-1">
            {NAVIGATION_ITEMS.map(({ section, icon: Icon }) => (
              <li
                key={section}
                className={cn(
                  'flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13px]',
                  section === 'overview' && 'bg-primary-soft font-semibold text-primary',
                )}
              >
                <Icon size={17} strokeWidth={1.75} />
                {t(`sections.${section}.title`)}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-5 p-4 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
            <div role="status">
              <p className="text-sm text-muted-foreground">
                {person ? t('landing.demo.totalOf', { name }) : t('landing.demo.familyTotal')}
              </p>
              <p className="text-4xl font-semibold tabular-nums sm:text-[44px]/[52px]">
                {price(totalOf(person))}
              </p>
            </div>
            <p className="pb-1.5 text-sm text-muted-foreground">{t('landing.demo.example')}</p>
          </div>

          <div
            role="group"
            aria-label={t('landing.demo.choose')}
            className="grid grid-cols-2 gap-2 sm:grid-cols-5"
          >
            {[undefined, ...PEOPLE].map((one) => (
              <button
                key={one ?? 'everyone'}
                type="button"
                aria-pressed={one === person}
                onClick={() => setPerson(one)}
                className={cn(
                  'flex min-h-14 items-center gap-2.5 rounded-lg border bg-popover px-3 py-2 text-left transition-colors hover:border-input',
                  !one && 'max-sm:col-span-2',
                  one === person && 'border-primary ring-1 ring-primary hover:border-primary',
                )}
              >
                {one ? (
                  <Initial person={one} />
                ) : (
                  <span
                    aria-hidden
                    className="grid size-8 shrink-0 grid-cols-2 gap-0.5 p-1 sm:max-lg:hidden"
                  >
                    {PEOPLE.map((each) => (
                      <span key={each} className={cn('rounded-full', COLORS[each].strong)} />
                    ))}
                  </span>
                )}
                <span className="min-w-0 text-sm">
                  <span className="block truncate font-medium">
                    {one ? t(`landing.demo.people.${one}`) : t('landing.demo.everyone')}
                  </span>{' '}
                  <span className="block text-muted-foreground tabular-nums">
                    {price(totalOf(one))}
                  </span>
                </span>
              </button>
            ))}
          </div>

          <div className="grid gap-5 md:grid-cols-[1.25fr_1fr]">
            <div role="img" aria-label={t('landing.demo.chart', { name })} className="min-w-0">
              <p className="mb-4 text-sm font-semibold">{t('landing.demo.overTime')}</p>
              <MonthBars {...(person && { person })} className="h-44" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold">{t('landing.demo.recent')}</h2>
              {/* As high as four rows, so that the page does not jump. */}
              <ul className="mt-1 min-h-[228px] divide-y text-sm">
                {treatmentsOf(person)
                  .slice(0, SHOWN_TREATMENTS)
                  .map((treatment) => (
                    <TreatmentRow
                      key={`${treatment.person}${treatment.day}${treatment.month}`}
                      treatment={treatment}
                    />
                  ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
