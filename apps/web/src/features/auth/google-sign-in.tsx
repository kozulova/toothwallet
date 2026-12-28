import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import { createContext, type ReactNode, use, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/http';
import { signIn } from '@/lib/session';
import { useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';

const PROBLEMS = ['ACCOUNT_CONFLICT', 'GOOGLE_UNAVAILABLE', 'TOO_MANY_REQUESTS'] as const;
type Problem = (typeof PROBLEMS)[number] | 'SERVER_UNAVAILABLE' | 'NO_GOOGLE' | 'FAILED';

function problemOf(error: unknown): Problem {
  if (!(error instanceof ApiError) || !error.problem) return 'SERVER_UNAVAILABLE';
  const { code } = error.problem;
  return PROBLEMS.find((problem) => problem === code) ?? 'FAILED';
}

interface GoogleSignIn {
  isLoaded: boolean;
  isSigningIn: boolean;
  problem: Problem | undefined;
  handleCredential: (idToken: string | undefined) => void;
}

const GoogleSignInContext = createContext<GoogleSignIn | undefined>(undefined);

function useGoogleSignIn(): GoogleSignIn {
  const value = use(GoogleSignInContext);
  if (!value) throw new Error('Needs GoogleSignInProvider');
  return value;
}

/**
 * One sign-in for all buttons of a page. Google keeps a single callback per page, so the buttons
 * could not have separate ones. Google's script is loaded here only, never next to dental records.
 */
export function GoogleSignInProvider({ children }: { children: ReactNode }) {
  const { language } = useSettings();
  const [isLoaded, setIsLoaded] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  const isBusy = useRef(false);

  const value = useMemo((): GoogleSignIn => {
    async function send(idToken: string): Promise<void> {
      isBusy.current = true;
      setProblem(undefined);
      setIsSigningIn(true);
      try {
        await signIn(idToken);
      } catch (error) {
        setProblem(problemOf(error));
        setIsSigningIn(false);
      } finally {
        isBusy.current = false;
      }
    }

    return {
      isLoaded,
      isSigningIn,
      problem,
      handleCredential: (idToken) => {
        if (isBusy.current) return;
        if (idToken) void send(idToken);
        else setProblem('FAILED');
      },
    };
  }, [isLoaded, isSigningIn, problem]);

  return (
    <GoogleOAuthProvider
      clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}
      locale={language}
      onScriptLoadSuccess={() => setIsLoaded(true)}
      onScriptLoadError={() => setProblem('NO_GOOGLE')}
    >
      <GoogleSignInContext value={value}>{children}</GoogleSignInContext>
    </GoogleOAuthProvider>
  );
}

const STYLES = {
  /** The main action of a page. */
  large: { props: { size: 'large', theme: 'filled_black', width: 260 }, box: 'h-11 w-[260px]' },
  /** Beside other things, for example in a navigation bar. */
  medium: { props: { size: 'medium', theme: 'outline' }, box: 'h-8 min-w-[190px]' },
  /** The same on a phone, with fewer words. */
  small: { props: { size: 'medium', theme: 'outline', text: 'signin' }, box: 'h-8 min-w-[96px]' },
} as const;

/** Google draws the button itself, as its rules ask. Needs GoogleSignInProvider. */
export function GoogleSignInButton({
  variant = 'large',
  className,
}: {
  variant?: keyof typeof STYLES;
  className?: string;
}) {
  const { t } = useTranslation();
  const { isLoaded, isSigningIn, problem, handleCredential } = useGoogleSignIn();
  const { props, box } = STYLES[variant];

  if (problem === 'NO_GOOGLE') {
    return (
      <Button
        variant="outline"
        size={variant === 'large' ? 'default' : 'sm'}
        className={cn('rounded-full', className)}
        onClick={() => window.location.reload()}
      >
        {t('auth.loadAgain')}
      </Button>
    );
  }

  return (
    <div className={cn('relative flex items-center justify-center', box, className)}>
      {/* The place of the button until Google has drawn it, and while signing in. */}
      {(isSigningIn || !isLoaded) && (
        <span
          aria-hidden
          className="absolute inset-0 flex items-center justify-center gap-2 rounded-full bg-accent text-sm font-medium"
        >
          {isSigningIn && (
            <>
              <LoaderCircle size={16} className="animate-spin" />
              {variant !== 'small' && t('auth.signingIn')}
            </>
          )}
        </span>
      )}
      {/* Hidden, not removed, so that it need not load again. */}
      <div className={isSigningIn ? 'hidden' : 'relative [color-scheme:light]'}>
        <GoogleLogin
          text="continue_with"
          shape="pill"
          {...props}
          onSuccess={({ credential }) => handleCredential(credential)}
          onError={() => handleCredential(undefined)}
        />
      </div>
    </div>
  );
}

/** What is happening, for whichever button was used. */
export function GoogleSignInStatus({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { isSigningIn, problem } = useGoogleSignIn();

  return (
    <>
      <p role="status" className="sr-only">
        {isSigningIn && t('auth.signingIn')}
      </p>
      {problem && (
        <div role="alert" className={cn('bg-destructive-soft', className)}>
          <p className="mx-auto flex w-full max-w-[1200px] items-start gap-2 px-5 py-3 md:px-8">
            <CircleAlert aria-hidden size={20} className="mt-0.5 shrink-0 text-destructive" />
            {t(`auth.problems.${problem}`)}
          </p>
        </div>
      )}
    </>
  );
}
