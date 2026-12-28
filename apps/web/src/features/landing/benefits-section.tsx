import { FolderHeart, type LucideIcon, PieChart, Stethoscope, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

import { COLORS, monthName, PEOPLE, totalOf, TREATMENTS, treatmentsOf, price } from './demo-data';
import { Initial, TreatmentRow } from './mock-parts';
import { Portrait } from './portrait';
import { SectionTitle, WIDTH } from './section';

export function BenefitsSection() {
  const { t } = useTranslation();

  return (
    <section id="features" className={cn(WIDTH, 'scroll-mt-20 py-20 md:py-28')}>
      <SectionTitle title={t('landing.benefits.title')} />
      <div className="mt-12 grid gap-4 md:grid-cols-12 md:gap-5">
        <Benefit name="treatments" icon={Stethoscope} className="bg-card md:col-span-7">
          <ul className="divide-y rounded-xl bg-popover px-4 text-sm">
            {TREATMENTS.slice(0, 2).map((treatment) => (
              <TreatmentRow key={treatment.name} treatment={treatment} />
            ))}
          </ul>
        </Benefit>
        <Benefit name="family" icon={Users} className="bg-lilac-soft md:col-span-5">
          <div className="-mb-6 flex justify-center md:-mb-8">
            {PEOPLE.map((person) => (
              <Portrait key={person} person={person} className="w-1/4 max-w-28" />
            ))}
          </div>
        </Benefit>
        <Benefit name="expenses" icon={PieChart} className="bg-peach-soft md:col-span-5">
          <div className="flex h-10 gap-1 overflow-hidden rounded-lg">
            {PEOPLE.map((person) => (
              <div
                key={person}
                className={COLORS[person].strong}
                style={{ width: `${(totalOf(person) / totalOf()) * 100}%` }}
              />
            ))}
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 md:max-lg:grid-cols-1 text-sm text-ink">
            {PEOPLE.map((person) => (
              <li key={person} className="flex items-center gap-2">
                <span className={cn('size-2.5 shrink-0 rounded-full', COLORS[person].strong)} />
                {t(`landing.demo.people.${person}`)}
                <span className="ml-auto font-semibold tabular-nums">{price(totalOf(person))}</span>
              </li>
            ))}
          </ul>
        </Benefit>
        <Benefit name="history" icon={FolderHeart} className="bg-card md:col-span-7">
          <div className="flex items-center gap-3 rounded-xl bg-popover p-4 text-sm">
            <Initial person="noah" />
            <ol className="flex flex-1 flex-wrap items-center gap-x-6 gap-y-3">
              {[...treatmentsOf('noah')].reverse().map(({ name, day, month }) => (
                <li key={name}>
                  <span className="block font-medium">{t(`landing.demo.treatments.${name}`)}</span>
                  <span className="text-xs text-muted-foreground">
                    {day} {monthName(month)}
                  </span>
                </li>
              ))}
            </ol>
            <span className="rounded-full bg-sky-soft px-3 py-1 font-medium text-ink">
              {t('landing.benefits.records', { count: treatmentsOf('noah').length })}
            </span>
          </div>
        </Benefit>
      </div>
    </section>
  );
}

/** The small example below the text repeats what the text says, so screen readers skip it. */
function Benefit({
  name,
  icon: Icon,
  className,
  children,
}: {
  name: 'treatments' | 'family' | 'expenses' | 'history';
  icon: LucideIcon;
  className: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();

  return (
    <article
      className={cn(
        'group flex flex-col justify-between gap-8 overflow-hidden rounded-3xl p-6 md:p-8',
        className,
      )}
    >
      <div>
        <Icon aria-hidden size={28} strokeWidth={1.75} className="text-ink" />
        <h3 className="mt-4 font-display text-2xl font-semibold text-ink">
          {t(`landing.benefits.${name}.title`)}
        </h3>
        <p className="mt-2 max-w-md text-base/6 text-foreground/80">
          {t(`landing.benefits.${name}.text`)}
        </p>
      </div>
      <div
        aria-hidden
        className="transition-transform duration-300 ease-out group-hover:-translate-y-1"
      >
        {children}
      </div>
    </article>
  );
}
