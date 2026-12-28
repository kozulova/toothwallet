import { Check, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { TREATMENTS } from './demo-data';
import { Initial, MockCard, TreatmentRow } from './mock-parts';
import { SectionTitle, WIDTH } from './section';

export function StepsSection() {
  const { t } = useTranslation();

  return (
    <section id="how-it-works" className="scroll-mt-16 bg-mint-soft py-20 md:py-28">
      <div className={WIDTH}>
        <SectionTitle title={t('landing.steps.title')} />
        <ol className="mt-12 grid gap-12 md:grid-cols-3 md:gap-8">
          <Step number={1} name="signIn">
            <div className="flex w-full items-center gap-3">
              <Initial person="alex" />
              <span className="min-w-0">
                <span className="block font-medium">{t('landing.demo.people.alex')}</span>
                <span className="block text-xs text-muted-foreground">
                  {t('landing.steps.account')}
                </span>
              </span>
              <Check size={20} className="ml-auto text-primary" />
            </div>
          </Step>
          <Step number={2} name="family">
            <div className="flex flex-wrap gap-2">
              {(['sarah', 'emma', 'noah'] as const).map((person) => (
                <span
                  key={person}
                  className="flex items-center gap-2 rounded-full border py-1 pr-3 pl-1"
                >
                  <Initial person={person} className="size-7" />
                  {t(`landing.demo.people.${person}`)}
                </span>
              ))}
              <span className="flex items-center gap-1.5 rounded-full border border-dashed border-input px-3 py-1.5 text-muted-foreground">
                <Plus size={16} />
                {t('landing.steps.addMember')}
              </span>
            </div>
          </Step>
          <Step number={3} name="track">
            <ul className="w-full">
              {TREATMENTS.slice(3, 4).map((treatment) => (
                <TreatmentRow key={treatment.name} treatment={treatment} />
              ))}
            </ul>
          </Step>
        </ol>
      </div>
    </section>
  );
}

function Step({
  number,
  name,
  children,
}: {
  number: number;
  name: 'signIn' | 'family' | 'track';
  children: ReactNode;
}) {
  const { t } = useTranslation();

  return (
    <li className="relative flex flex-col">
      {/* The line to the next step. */}
      {number < 3 && (
        <span
          aria-hidden
          className="absolute top-6 left-16 h-0.5 w-[calc(100%-48px)] bg-primary/25 max-md:hidden"
        />
      )}
      <span
        aria-hidden
        className="flex size-12 items-center justify-center rounded-full bg-primary font-display text-2xl font-semibold text-primary-foreground"
      >
        {number}
      </span>
      <h3 className="mt-5 font-display text-2xl font-semibold text-ink">
        {t(`landing.steps.${name}.title`)}
      </h3>
      <p className="mt-2 mb-6 max-w-sm text-foreground/80">{t(`landing.steps.${name}.text`)}</p>
      <div aria-hidden className="settle mt-auto">
        <MockCard className="flex items-center text-sm md:min-h-32">{children}</MockCard>
      </div>
    </li>
  );
}
