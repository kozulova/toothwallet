import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

import { COLORS, PEOPLE } from './demo-data';
import { Portrait } from './portrait';
import { SectionTitle, WIDTH } from './section';

const FACTS = ['account', 'profiles', 'records', 'expenses'] as const;

export function FamilySection() {
  const { t } = useTranslation();

  return (
    <section id="families" className="scroll-mt-16 bg-card py-20 md:py-28">
      <div className={WIDTH}>
        <SectionTitle
          title={t('landing.family.title')}
          text={t('landing.family.text')}
          className="mx-auto text-center"
        />
        <ul className="mx-auto mt-14 grid max-w-5xl grid-cols-2 gap-3 sm:gap-5 md:grid-cols-4">
          {PEOPLE.map((person) => {
            const isChild = person === 'emma' || person === 'noah';
            return (
              <li key={person} className="flex flex-col text-center">
                {/* An arch, like a tooth. */}
                <div
                  className={cn(
                    'flex aspect-[4/5] items-end justify-center overflow-hidden rounded-t-full rounded-b-3xl',
                    COLORS[person].soft,
                  )}
                >
                  <Portrait
                    person={person}
                    className={cn('settle', isChild ? 'w-[72%]' : 'w-[94%]')}
                  />
                </div>
                <h3 className="mt-4 font-display text-2xl font-semibold text-ink">
                  {t(`landing.demo.people.${person}`)}
                </h3>
                <p className="text-muted-foreground">{t(`landing.family.roles.${person}`)}</p>
              </li>
            );
          })}
        </ul>
        <dl className="mt-14 grid gap-x-12 gap-y-8 border-t pt-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-x-8">
          {FACTS.map((fact) => (
            <div key={fact}>
              <dt className="text-lg font-semibold text-ink">
                {t(`landing.family.facts.${fact}.title`)}
              </dt>
              <dd className="mt-1 text-muted-foreground">
                {t(`landing.family.facts.${fact}.text`)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
