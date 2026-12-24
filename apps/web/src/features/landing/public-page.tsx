import { type ReactNode, useLayoutEffect } from 'react';

import { keepLight } from '@/lib/settings';

import { SiteFooter } from './site-footer';
import { SiteHeader } from './site-header';

/** The frame of every page that needs no sign-in. */
export function PublicPage({
  action,
  status,
  children,
}: {
  action?: ReactNode;
  status?: ReactNode;
  children: ReactNode;
}) {
  useLayoutEffect(keepLight, []);

  return (
    <div data-public-page className="flex min-h-dvh flex-col">
      <SiteHeader action={action} status={status} />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
