import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { LanguageSwitch } from '@/components/language-switch';
import { Logo } from '@/components/logo';
import { cn } from '@/lib/utils';

import { SectionLink, WIDTH } from './section';

const LINK = 'inline-flex min-h-11 items-center text-ink underline-offset-4 hover:underline';

export function SiteFooter() {
  const { t } = useTranslation();

  return (
    <footer className="border-t">
      <div className={cn(WIDTH, 'grid gap-8 py-12 md:grid-cols-[1fr_auto_auto] md:gap-20')}>
        <div className="max-w-sm">
          <Logo className="font-display text-[22px] text-ink" />
          <p className="mt-3 text-muted-foreground">{t('landing.footer.about')}</p>
          <LanguageSwitch className="mt-3 text-ink underline-offset-4 hover:underline" />
        </div>
        <LinkList label={t('landing.footer.product')}>
          <SectionLink section="features" className={LINK}>
            {t('landing.links.features')}
          </SectionLink>
          <SectionLink section="how-it-works" className={LINK}>
            {t('landing.links.how-it-works')}
          </SectionLink>
          <SectionLink section="faq" className={LINK}>
            {t('landing.links.faq')}
          </SectionLink>
        </LinkList>
        <LinkList label={t('landing.footer.legal')}>
          {(['privacy', 'terms', 'contact'] as const).map((page) => (
            <Link key={page} to={`/${page}`} className={LINK}>
              {t(`info.${page}.title`)}
            </Link>
          ))}
        </LinkList>
      </div>
    </footer>
  );
}

function LinkList({ label, children }: { label: string; children: ReactNode[] }) {
  return (
    <nav aria-label={label}>
      <ul>
        {children.map((link, index) => (
          <li key={index}>{link}</li>
        ))}
      </ul>
    </nav>
  );
}
