import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

import { COLORS, PEOPLE, totalOf, TREATMENTS, price } from './demo-data';
import { MockCard, MonthBars, Picture, TreatmentRow } from './mock-parts';
import { SectionTitle, WIDTH } from './section';

export function ExpensesSection() {
  const { t } = useTranslation();
  const highest = Math.max(...PEOPLE.map(totalOf));

  return (
    <section className={cn(WIDTH, 'py-20 md:py-28')}>
      <div className="rounded-[32px] bg-mint-soft px-4 py-12 sm:p-10 lg:p-16">
        <SectionTitle
          title={t('landing.expenses.title')}
          text={t('landing.expenses.text')}
          className="max-sm:px-2"
        />
        <Picture
          label={t('landing.expenses.picture', {
            total: price(totalOf()),
            people: PEOPLE.map(
              (person) => `${t(`landing.demo.people.${person}`)} ${price(totalOf(person))}`,
            ).join(', '),
          })}
          className="mt-10 grid gap-4 md:grid-cols-[1fr_1.6fr]"
        >
          <MockCard className="settle flex flex-col justify-center md:p-6">
            <p className="text-muted-foreground">{t('landing.demo.familyTotal')}</p>
            <p className="font-display text-6xl font-semibold text-ink tabular-nums">
              {price(totalOf())}
            </p>
          </MockCard>
          <MockCard className="settle md:p-6">
            <p className="font-semibold">{t('landing.demo.overTime')}</p>
            <MonthBars className="mt-4 h-40" />
          </MockCard>
          <MockCard className="settle md:p-6">
            <p className="font-semibold">{t('landing.expenses.byPerson')}</p>
            <ul className="mt-4 flex flex-col gap-4">
              {PEOPLE.map((person) => (
                <li key={person}>
                  <div className="flex justify-between">
                    <span>{t(`landing.demo.people.${person}`)}</span>
                    <span className="font-semibold tabular-nums">{price(totalOf(person))}</span>
                  </div>
                  <div
                    className={cn('mt-1.5 h-2.5 rounded-full', COLORS[person].strong)}
                    style={{ width: `${(totalOf(person) / highest) * 100}%` }}
                  />
                </li>
              ))}
            </ul>
          </MockCard>
          <MockCard className="settle md:p-6">
            <p className="font-semibold">{t('landing.expenses.recent')}</p>
            <ul className="mt-1 divide-y">
              {TREATMENTS.slice(0, 4).map((treatment) => (
                <TreatmentRow key={treatment.name} treatment={treatment} />
              ))}
            </ul>
          </MockCard>
        </Picture>
        <p className="mt-4 text-sm text-foreground/75 max-sm:px-2">{t('landing.demo.example')}</p>
      </div>
    </section>
  );
}
