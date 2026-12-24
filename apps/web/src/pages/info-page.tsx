import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';

import { PublicPage } from '@/features/landing/public-page';
import { WIDTH } from '@/features/landing/section';
import { cn } from '@/lib/utils';

const PAGES = { '/privacy': 'privacy', '/terms': 'terms', '/contact': 'contact' } as const;

/** Stands in for the privacy policy, the terms and the contact page until they are written. */
export function Component() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const page = PAGES[pathname.replace(/\/$/, '') as keyof typeof PAGES];

  useEffect(() => {
    document.title = `${t(`info.${page}.title`)} · ${t('app.name')}`;
    window.scrollTo(0, 0);
  }, [t, page]);

  return (
    <PublicPage>
      <div className={cn(WIDTH, 'py-16 md:py-24')}>
        <h1 className="font-display text-5xl font-semibold text-ink">{t(`info.${page}.title`)}</h1>
        <p className="mt-5 max-w-prose text-lg/7">{t(`info.${page}.text`)}</p>
        <Link
          to="/"
          className="mt-8 inline-flex min-h-11 items-center text-primary underline underline-offset-4"
        >
          {t('info.back')}
        </Link>
      </div>
    </PublicPage>
  );
}
