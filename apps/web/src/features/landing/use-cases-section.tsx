import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

import { PEOPLE, type Person } from './demo-data';
import { Portrait } from './portrait';
import { SectionTitle, WIDTH } from './section';

const CASES: {
  name: 'parents' | 'couples' | 'individuals' | 'budgets';
  people: readonly Person[];
  color: string;
}[] = [
  { name: 'parents', people: ['emma', 'noah'], color: 'bg-peach-soft' },
  { name: 'couples', people: ['sarah', 'alex'], color: 'bg-lilac-soft' },
  { name: 'individuals', people: ['alex'], color: 'bg-mint-soft' },
  { name: 'budgets', people: PEOPLE, color: 'bg-sky-soft' },
];

export function UseCasesSection() {
  const { t } = useTranslation();

  return (
    <section className={cn(WIDTH, 'pb-20 md:pb-28')}>
      <SectionTitle title={t('landing.useCases.title')} />
      <div className="mt-12 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
        {CASES.map(({ name, people, color }) => (
          <article key={name} className="group">
            <div
              aria-hidden
              className={cn(
                'flex h-40 items-end justify-center overflow-hidden rounded-3xl px-4',
                color,
              )}
            >
              {people.map((person) => (
                <Portrait
                  key={person}
                  person={person}
                  className={cn(
                    'translate-y-3 transition-transform duration-300 ease-out group-hover:translate-y-0',
                    people.length > 2 ? '-mx-1.5 w-[30%]' : 'w-32',
                  )}
                />
              ))}
            </div>
            <h3 className="mt-5 font-display text-[22px]/7 font-semibold text-balance text-ink">
              {t(`landing.useCases.${name}.title`)}
            </h3>
            <p className="mt-2 text-muted-foreground">{t(`landing.useCases.${name}.text`)}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
