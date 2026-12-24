import { useTranslation } from 'react-i18next';

import { AccordionItem } from '@/components/accordion';
import { cn } from '@/lib/utils';

import { SectionTitle, WIDTH } from './section';

const QUESTIONS = [
  'what',
  'price',
  'children',
  'spouse',
  'accounts',
  'past',
  'total',
  'diagnosis',
] as const;

export function FaqSection() {
  const { t } = useTranslation();

  return (
    <section
      id="faq"
      className={cn(
        WIDTH,
        'grid scroll-mt-20 gap-10 py-20 md:py-28 lg:grid-cols-[1fr_1.6fr] lg:gap-20',
      )}
    >
      <SectionTitle title={t('landing.faq.title')} />
      <div className="border-t text-ink">
        {QUESTIONS.map((question) => (
          <AccordionItem key={question} title={t(`landing.faq.${question}.question`)}>
            {t(`landing.faq.${question}.answer`)}
          </AccordionItem>
        ))}
      </div>
    </section>
  );
}
