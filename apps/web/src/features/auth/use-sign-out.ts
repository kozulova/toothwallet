import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { signOut } from '@/lib/session';

/** Signing out from a button. Says so if it did not work, because the user is still signed in then. */
export function useSignOut() {
  const { t } = useTranslation();
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function handleSignOut(): Promise<void> {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      await signOut();
    } catch {
      toast.error(t('auth.signOutFailed'));
      setIsSigningOut(false);
    }
  }

  return { isSigningOut, handleSignOut };
}
