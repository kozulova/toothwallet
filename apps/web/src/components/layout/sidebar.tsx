import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router';

import { AddNewMenu } from '@/components/add-new-menu';
import { cn } from '@/lib/utils';

import { isInSection, NAVIGATION_ITEMS } from './navigation-items';
import { SidebarProfile } from './sidebar-profile';

/** Full width from 1,024 px, narrow with small labels from 768 px, hidden below. */
export function Sidebar() {
  const { t } = useTranslation();
  const { pathname } = useLocation();

  return (
    <aside className="sticky top-0 hidden h-dvh w-[72px] shrink-0 flex-col gap-6 overflow-y-auto bg-card px-2 py-6 md:flex lg:w-60 lg:px-4">
      <p className="hidden px-3 text-lg font-semibold lg:block">{t('app.name')}</p>
      <AddNewMenu />
      <nav aria-label={t('layout.mainNavigation')}>
        <ul className="flex flex-col gap-1">
          {NAVIGATION_ITEMS.map(({ section, to, icon: Icon }) => (
            <li key={section}>
              <NavLink
                to={to}
                end={to === '/'}
                aria-label={t(`sections.${section}.title`)}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-10 flex-col items-center justify-center gap-1 rounded-md py-2 text-xs hover:bg-accent lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-sm',
                    (isActive || isInSection(section, pathname)) &&
                      'bg-primary-soft font-semibold text-primary hover:bg-primary-soft',
                  )
                }
              >
                <Icon aria-hidden size={20} strokeWidth={1.75} />
                <span className="lg:hidden">{t(`sections.${section}.shortTitle`)}</span>
                <span className="hidden lg:inline">{t(`sections.${section}.title`)}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <SidebarProfile />
    </aside>
  );
}
