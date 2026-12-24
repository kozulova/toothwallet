import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/session';

import { useSignOut } from './use-sign-out';

/** Who is signed in, and signing out. */
export function AccountSetting() {
  const { t } = useTranslation();
  const session = useAuth();
  const { isSigningOut, handleSignOut } = useSignOut();
  if (session.status !== 'signedIn') return null;
  const { name, email } = session.user;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        {name && <p className="font-medium wrap-anywhere">{name}</p>}
        <p className="text-sm wrap-anywhere text-muted-foreground">{email}</p>
      </div>
      <Button variant="outline" aria-disabled={isSigningOut} onClick={() => void handleSignOut()}>
        {isSigningOut ? t('auth.signingOut') : t('auth.signOut')}
      </Button>
    </div>
  );
}
