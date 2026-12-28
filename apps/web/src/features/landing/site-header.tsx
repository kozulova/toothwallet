import { Menu, X } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { LanguageSwitch } from '@/components/language-switch';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { SECTION_LINKS, SectionLink, WIDTH } from './section';

/** `action` is on the right, and `status` below the bar, where it is seen from the whole page. */
export function SiteHeader({ action, status }: { action?: ReactNode; status?: ReactNode }) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [isOpen]);

  return (
    <header className="sticky top-0 z-20 border-b bg-background">
      <div
        className={cn(
          WIDTH,
          'flex h-16 items-center justify-between gap-3 lg:grid lg:h-[72px] lg:grid-cols-[1fr_auto_1fr]',
        )}
      >
        <Link to="/" aria-label={t('landing.home')} className="rounded-md">
          <Logo className="font-display text-[22px] text-ink max-[374px]:text-lg" />
        </Link>
        <nav aria-label={t('layout.mainNavigation')} className="max-lg:hidden">
          <ul className="flex gap-1">
            {SECTION_LINKS.map((section) => (
              <li key={section}>
                <SectionLink
                  section={section}
                  className="flex h-10 items-center rounded-full px-3 font-medium whitespace-nowrap text-ink xl:px-4 transition-colors hover:bg-accent"
                >
                  {t(`landing.links.${section}`)}
                </SectionLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-1 justify-self-end">
          <LanguageSwitch className="px-3 text-sm text-ink hover:bg-accent max-xl:hidden" />
          {action}
          <Button
            ref={toggle}
            variant="ghost"
            size="icon"
            className="-mr-2.5 rounded-full lg:hidden"
            aria-label={t(isOpen ? 'landing.closeMenu' : 'landing.openMenu')}
            aria-expanded={isOpen}
            aria-controls="site-menu"
            onClick={() => setIsOpen(!isOpen)}
          >
            {isOpen ? <X className="size-6" /> : <Menu className="size-6" />}
          </Button>
        </div>
      </div>
      <nav
        id="site-menu"
        hidden={!isOpen}
        aria-label={t('landing.menu')}
        className="border-t px-5 py-2 lg:hidden"
      >
        <ul>
          {SECTION_LINKS.map((section) => (
            <li key={section}>
              <SectionLink
                section={section}
                onClick={() => setIsOpen(false)}
                className="flex h-12 items-center text-lg font-medium text-ink"
              >
                {t(`landing.links.${section}`)}
              </SectionLink>
            </li>
          ))}
          <li>
            <LanguageSwitch className="h-12 text-lg text-ink" />
          </li>
        </ul>
      </nav>
      {status}
    </header>
  );
}
