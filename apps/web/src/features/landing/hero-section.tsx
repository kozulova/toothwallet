import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { GoogleSignInButton } from '@/features/auth/google-sign-in';
import { cn } from '@/lib/utils';

import { SectionLink, WIDTH } from './section';
import { TryOverview } from './try-overview';

export function HeroSection() {
  const { t } = useTranslation();

  return (
    <div className="relative isolate overflow-hidden pb-16 md:pb-24">
      <div className={cn(WIDTH, 'flex flex-col items-center pt-12 text-center md:pt-16')}>
        <h1 className="max-w-4xl font-display text-[44px]/[1.02] font-bold tracking-[-0.02em] text-balance text-ink sm:text-6xl/[1.02] lg:text-[76px]/[1]">
          {t('landing.hero.title')}
        </h1>
        <p className="mt-5 max-w-2xl text-lg/7 text-pretty text-muted-foreground md:text-xl/8">
          {t('landing.hero.text')}
        </p>
        <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
          <GoogleSignInButton />
          <Button asChild variant="outline" className="h-11 rounded-full px-6 lg:h-10">
            <SectionLink section="features">{t('landing.hero.explore')}</SectionLink>
          </Button>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">{t('landing.hero.free')}</p>
      </div>
      <div className="relative mx-auto mt-10 w-full max-w-[1200px] px-3 pt-10 sm:px-5 md:mt-12 md:px-8">
        {/* A wide hill behind the family and the window. */}
        <div
          aria-hidden
          className="absolute top-0 -bottom-16 left-1/2 -z-10 w-[max(135vw,900px)] -translate-x-1/2 [border-radius:50%_50%_0_0/160px_160px_0_0] bg-mint-soft md:-bottom-24"
        />
        <TryOverview />
      </div>
    </div>
  );
}
