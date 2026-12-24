import { useTranslation } from 'react-i18next';

import { GoogleSignInButton } from '@/features/auth/google-sign-in';
import { cn } from '@/lib/utils';

import { PEOPLE } from './demo-data';
import { Portrait } from './portrait';
import { SectionTitle, WIDTH } from './section';

export function FinalSection() {
  const { t } = useTranslation();

  return (
    <section className={cn(WIDTH, 'pb-20 md:pb-28')}>
      <div className="flex flex-col items-center overflow-hidden rounded-[32px] bg-peach-soft px-5 pt-14 text-center md:pt-20">
        <SectionTitle title={t('landing.final.title')} text={t('landing.final.text')} />
        <GoogleSignInButton className="mt-8" />
        <p className="mt-4 max-w-md text-sm text-foreground/75">{t('auth.privacy')}</p>
        <div className="mt-10 flex w-full max-w-2xl justify-center">
          {PEOPLE.map((person) => (
            <Portrait key={person} person={person} className="settle w-1/4" />
          ))}
        </div>
      </div>
    </section>
  );
}
