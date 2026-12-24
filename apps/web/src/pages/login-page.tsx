import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import { PRODUCT } from '@toothwallet/shared';
import { CircleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Location, Navigate, useLocation } from 'react-router';

import { Button } from '@/components/ui/button';
import { WaitingForSession } from '@/features/auth/require-user';
import { ApiError } from '@/lib/http';
import { signIn, useAuth } from '@/lib/session';

const PROBLEMS = ['ACCOUNT_CONFLICT', 'GOOGLE_UNAVAILABLE', 'TOO_MANY_REQUESTS'] as const;
type Problem = (typeof PROBLEMS)[number] | 'SERVER_UNAVAILABLE' | 'NO_GOOGLE' | 'FAILED';

function problemOf(error: unknown): Problem {
  if (!(error instanceof ApiError) || !error.problem) return 'SERVER_UNAVAILABLE';
  const { code } = error.problem;
  return PROBLEMS.find((problem) => problem === code) ?? 'FAILED';
}

export function Component() {
  const { t } = useTranslation();
  const session = useAuth();
  const { state } = useLocation() as Location<{ from?: Location } | null>;
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [problem, setProblem] = useState<Problem>();

  useEffect(() => {
    document.title = `${t('auth.title')} · ${t('app.name')}`;
  }, [t]);

  if (session.status === 'signedIn') return <Navigate to={state?.from ?? '/'} replace />;
  if (session.status !== 'signedOut') {
    return <WaitingForSession isUnavailable={session.status === 'unavailable'} />;
  }

  async function handleCredential(idToken: string | undefined): Promise<void> {
    if (!idToken) {
      setProblem('FAILED');
      return;
    }
    setProblem(undefined);
    setIsSigningIn(true);
    try {
      await signIn(idToken);
    } catch (error) {
      setProblem(problemOf(error));
      setIsSigningIn(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-8 px-4 py-10">
      <div>
        <h1 className="text-[28px]/[34px] font-semibold">{t('app.name')}</h1>
        <p className="mt-2 text-muted-foreground">{PRODUCT.tagline}</p>
      </div>
      {/* Google's script is loaded here only, never next to dental records. */}
      <GoogleOAuthProvider
        clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}
        locale="en"
        onScriptLoadError={() => setProblem('NO_GOOGLE')}
      >
        <div className="flex flex-col gap-4">
          {/* Google draws the button. Hidden, not removed, so that it need not load again. */}
          <div className={isSigningIn ? 'hidden' : 'min-h-11 [color-scheme:light]'}>
            <GoogleLogin
              text="continue_with"
              size="large"
              onSuccess={({ credential }) => void handleCredential(credential)}
              onError={() => setProblem('FAILED')}
            />
          </div>
          <p role="status" className="empty:hidden">
            {isSigningIn && t('auth.signingIn')}
          </p>
          {problem && (
            <div role="alert" className="flex flex-col items-start gap-3">
              <p className="flex items-start gap-2">
                <CircleAlert aria-hidden size={20} className="mt-0.5 shrink-0 text-destructive" />
                {t(`auth.problems.${problem}`)}
              </p>
              {problem === 'NO_GOOGLE' && (
                <Button variant="outline" onClick={() => window.location.reload()}>
                  {t('actions.tryAgain')}
                </Button>
              )}
            </div>
          )}
        </div>
      </GoogleOAuthProvider>
      <p className="text-sm text-muted-foreground">{t('auth.privacy')}</p>
    </main>
  );
}
