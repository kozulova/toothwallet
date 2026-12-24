import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, type ReactNode, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Location, Navigate, Outlet, useLocation } from 'react-router';
import { toast } from 'sonner';

import { LoadingRows } from '@/components/states';
import { createQueryClient } from '@/lib/query-client';
import { restoreSession, useAuth } from '@/lib/session';

const LandingPage = lazy(() => import('@/pages/landing-page'));

const RETRY_INTERVAL_MS = 3_000;

/**
 * Shows the pages inside only to someone who is signed in. Everyone else sees the landing page, and
 * comes back to the page they asked for. The API checks again by itself.
 */
export function RequireUser() {
  const session = useAuth();
  const location = useLocation() as Location<{ afterSignIn?: Location } | null>;

  if (session.status === 'signedIn') {
    // Not called "from": dialogs use that name for the page they return to.
    const { afterSignIn } = location.state ?? {};
    if (afterSignIn) return <Navigate to={afterSignIn} replace />;
    return (
      <UserData key={session.user.id}>
        <Outlet />
      </UserData>
    );
  }
  if (session.status === 'signedOut') {
    if (location.pathname === '/') {
      return (
        <Suspense>
          <LandingPage />
        </Suspense>
      );
    }
    // Kept in the router and not in the address, so no link can send anyone to another website.
    return <Navigate to="/" replace state={session.byUser ? null : { afterSignIn: location }} />;
  }
  return <WaitingForSession isUnavailable={session.status === 'unavailable'} />;
}

/** Loaded records live only as long as their user is signed in. The next one never sees them. */
function UserData({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);

  useEffect(
    () => () => {
      queryClient.clear();
      toast.dismiss();
    },
    [queryClient],
  );

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

function WaitingForSession({ isUnavailable }: { isUnavailable: boolean }) {
  const { t } = useTranslation();

  useEffect(() => {
    if (!isUnavailable) return;
    const timer = setInterval(() => void restoreSession(), RETRY_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isUnavailable]);

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-16">
      {isUnavailable ? (
        <div role="alert">
          <h1 className="text-2xl font-semibold">{t('auth.unavailable')}</h1>
          <p className="mt-2 text-muted-foreground">{t('auth.unavailableHelp')}</p>
        </div>
      ) : (
        <LoadingRows rows={2} />
      )}
    </main>
  );
}
