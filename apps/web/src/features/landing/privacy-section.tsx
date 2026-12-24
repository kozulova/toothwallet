import { CircleUserRound, EyeOff, House, KeyRound, type LucideIcon, UserX } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

import { SectionTitle, WIDTH } from './section';

/** Only what Toothwallet really does. See docs/AUTHENTICATION.md. */
const POINTS: {
  name: 'google' | 'workspace' | 'owner' | 'members' | 'sharing';
  icon: LucideIcon;
}[] = [
  { name: 'google', icon: KeyRound },
  { name: 'workspace', icon: House },
  { name: 'owner', icon: CircleUserRound },
  { name: 'members', icon: UserX },
  { name: 'sharing', icon: EyeOff },
];

export function PrivacySection() {
  const { t } = useTranslation();

  return (
    <section className="bg-lilac-soft py-20 md:py-28">
      <div className={cn(WIDTH, 'grid gap-12 lg:grid-cols-2 lg:gap-20')}>
        <SectionTitle title={t('landing.privacy.title')} text={t('landing.privacy.text')} />
        <dl className="divide-y divide-lilac/30">
          {POINTS.map(({ name, icon: Icon }) => (
            <div key={name} className="grid grid-cols-[auto_1fr] gap-x-4 py-5 first:pt-0 last:pb-0">
              <dt className="contents text-lg font-semibold text-ink">
                <Icon aria-hidden size={24} strokeWidth={1.75} className="mt-0.5" />
                <span>{t(`landing.privacy.${name}.title`)}</span>
              </dt>
              <dd className="col-start-2 text-foreground/80">
                {t(`landing.privacy.${name}.text`)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
