import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router';

import { cn } from '@/lib/utils';

import { isInSection, NAVIGATION_ITEMS } from './navigation-items';

export function MobileNavigation() {
  const { t } = useTranslation();
  const { pathname } = useLocation();

  return (
    <nav
      aria-label={t('layout.mainNavigation')}
      className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-5">
        {NAVIGATION_ITEMS.map(({ section, to, icon: Icon }) => (
          <li key={section}>
            <NavLink
              to={to}
              end={to === '/'}
              aria-label={t(`sections.${section}.title`)}
              className={({ isActive }) =>
                cn(
                  'flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground',
                  (isActive || isInSection(section, pathname)) && 'font-semibold text-primary',
                )
              }
            >
              <Icon aria-hidden size={20} strokeWidth={1.75} />
              {t(`sections.${section}.shortTitle`)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
