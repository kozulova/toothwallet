import { useTranslation } from 'react-i18next';
import { Link, Outlet, ScrollRestoration, useMatch } from 'react-router';

import { AddNewSheet } from '@/components/add-new-menu';
import { Logo } from '@/components/logo';
import { Toaster } from '@/components/ui/sonner';
import { ConnectionBanner } from '@/features/system/connection-banner';
import { cn } from '@/lib/utils';

import { MobileNavigation } from './mobile-navigation';
import { Sidebar } from './sidebar';

export function AppLayout() {
  const { t } = useTranslation();
  const isNewVisit = useMatch('/visits/new') !== null;
  const isEditedVisit = useMatch('/visits/:id/edit') !== null;
  // On mobile, the buttons of a full-page form take the place of the navigation.
  const isForm = isNewVisit || isEditedVisit;

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-20 focus:rounded-md focus:bg-popover focus:px-4 focus:py-2"
      >
        {t('layout.skipToContent')}
      </a>

      <Sidebar />
      <header className="flex min-h-15 items-center justify-between border-b border-border px-4 md:hidden">
        <Link to="/" className="rounded-md">
          <Logo className="text-lg" />
        </Link>
        {!isForm && <AddNewSheet />}
      </header>

      {/* Bottom padding keeps content clear of the fixed mobile navigation. */}
      <div className={cn('flex min-w-0 flex-1 flex-col', !isForm && 'pb-20 md:pb-0')}>
        <ConnectionBanner />
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto flex w-full max-w-[1120px] grow flex-col px-4 pt-6 outline-none md:px-6 md:pb-10 lg:px-10 lg:pt-10"
        >
          <Outlet />
        </main>
      </div>

      {!isForm && <MobileNavigation />}
      {/* Clear of the navigation and form buttons on mobile */}
      <Toaster position="bottom-right" mobileOffset={{ bottom: 88 }} duration={5_000} />
      <ScrollRestoration />
    </div>
  );
}
