import { MapPin, Users, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

import { monthName, PEOPLE, totalOf, TREATMENTS, treatmentsOf, price } from './demo-data';
import { Initial, MockCard, MonthBars, Picture, TreatmentRow } from './mock-parts';
import { Portrait } from './portrait';
import { SectionTitle, WIDTH } from './section';

export function ShowcaseSection() {
  const { t } = useTranslation();

  return (
    <section className={cn(WIDTH, 'py-20 md:py-28')}>
      <SectionTitle title={t('landing.showcase.title')} />
      <div className="mt-14 flex flex-col gap-20 md:gap-28">
        <Showcase name="dashboard" className="bg-sky-soft">
          <div className="grid grid-cols-2 gap-3">
            <MockCard>
              <Wallet size={20} className="text-primary" />
              <p className="mt-3 text-muted-foreground">{t('landing.showcase.total')}</p>
              <p className="text-3xl font-semibold tabular-nums md:max-lg:text-2xl">
                {price(totalOf())}
              </p>
            </MockCard>
            <MockCard>
              <Users size={20} className="text-primary" />
              <p className="mt-3 text-muted-foreground">{t('landing.showcase.members')}</p>
              <p className="text-3xl font-semibold md:max-lg:text-2xl">{PEOPLE.length}</p>
            </MockCard>
            <MockCard className="col-span-2">
              <p className="font-semibold">{t('landing.demo.overTime')}</p>
              <MonthBars className="mt-3 h-28" />
            </MockCard>
            <MockCard className="col-span-2 py-2 md:py-3">
              <ul className="divide-y">
                {TREATMENTS.slice(0, 2).map((treatment) => (
                  <TreatmentRow key={treatment.name} treatment={treatment} />
                ))}
              </ul>
            </MockCard>
          </div>
        </Showcase>

        <Showcase name="profile" className="bg-peach-soft" isReversed>
          <div className="relative pt-24">
            <Portrait person="emma" className="absolute top-0 left-6 w-28" />
            <MockCard className="relative md:p-6">
              <div className="flex items-end justify-between gap-4 border-b pb-4">
                <div>
                  <p className="text-2xl font-semibold">{t('landing.demo.people.emma')}</p>
                  <p className="text-muted-foreground">{t('landing.showcase.child')}</p>
                </div>
                <div className="text-right">
                  <p className="text-muted-foreground">{t('landing.showcase.total')}</p>
                  <p className="text-2xl font-semibold tabular-nums">{price(totalOf('emma'))}</p>
                </div>
              </div>
              <p className="mt-4 font-semibold">{t('landing.showcase.treatmentHistory')}</p>
              <ul className="divide-y">
                {treatmentsOf('emma').map((treatment) => (
                  <TreatmentRow key={treatment.name} treatment={treatment} showPerson={false} />
                ))}
              </ul>
            </MockCard>
          </div>
        </Showcase>

        <Showcase name="history" className="bg-lilac-soft">
          <ol className="relative flex flex-col gap-3 before:absolute before:inset-y-6 before:left-[15px] before:w-0.5 before:bg-lilac/35">
            {TREATMENTS.filter(({ note, person }) => note ?? person === 'sarah')
              .slice(0, 4)
              .map(({ person, name, day, month, cost, clinic, note }) => (
                <li key={`${day}${month}`} className="flex gap-3">
                  <Initial person={person} className="relative mt-4 ring-3 ring-popover" />
                  <MockCard className="min-w-0 flex-1 md:p-4">
                    <div className="flex justify-between gap-3 font-semibold">
                      <span>{t(`landing.demo.treatments.${name}`)}</span>
                      <span className="tabular-nums">{price(cost)}</span>
                    </div>
                    <p className="text-muted-foreground">
                      {t(`landing.demo.people.${person}`)}, {day} {monthName(month)}
                    </p>
                    {clinic && (
                      <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
                        <MapPin size={14} className="shrink-0" />
                        {t(`landing.demo.clinics.${clinic}`)}
                      </p>
                    )}
                    {note && (
                      <p className="mt-2 rounded-md bg-card px-3 py-2">
                        {t(`landing.demo.notes.${note}`)}
                      </p>
                    )}
                  </MockCard>
                </li>
              ))}
          </ol>
        </Showcase>
      </div>
    </section>
  );
}

/** Text beside a picture of the app. `isReversed` puts the picture on the left. */
function Showcase({
  name,
  className,
  isReversed = false,
  children,
}: {
  name: 'dashboard' | 'profile' | 'history';
  className: string;
  isReversed?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();

  return (
    <div
      className={cn(
        'grid items-center gap-8 md:grid-cols-2 md:gap-10 lg:gap-16',
        isReversed ? 'lg:grid-cols-[7fr_5fr]' : 'lg:grid-cols-[5fr_7fr]',
      )}
    >
      <div className={cn(isReversed && 'md:order-2')}>
        <h3 className="font-display text-3xl font-semibold text-balance text-ink md:text-4xl">
          {t(`landing.showcase.${name}.title`)}
        </h3>
        <p className="mt-4 max-w-md text-lg/7 text-pretty text-muted-foreground">
          {t(`landing.showcase.${name}.text`)}
        </p>
      </div>
      <Picture
        label={t(`landing.showcase.${name}.picture`, {
          total: price(totalOf(name === 'profile' ? 'emma' : undefined)),
        })}
        className={cn('rounded-[32px] p-4 sm:p-8 lg:p-12', className)}
      >
        <div className="settle mx-auto max-w-lg">{children}</div>
      </Picture>
    </div>
  );
}
