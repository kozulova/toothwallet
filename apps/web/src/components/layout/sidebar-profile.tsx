import { LoaderCircle, LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useSignOut } from '@/features/auth/use-sign-out';
import { useFamily } from '@/features/family/api';
import { MemberAvatar } from '@/features/family/member-avatar';
import { memberName, useMemberLabels } from '@/features/family/use-member-labels';

const ROW =
  'flex min-h-11 w-full flex-col items-center justify-center gap-1 rounded-md py-2 text-xs hover:bg-accent lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-sm';

/** Who is signed in, their role, and signing out. On phones, the same is in Settings. */
export function SidebarProfile() {
  const { t } = useTranslation();
  const labels = useMemberLabels();
  const { isSigningOut, handleSignOut } = useSignOut();
  // The owner comes first, and is the only one who can sign in.
  const owner = useFamily().data?.members[0];
  const Icon = isSigningOut ? LoaderCircle : LogOut;

  return (
    <div className="mt-auto flex flex-col gap-1 border-t pt-4">
      {owner && (
        <Link to={`/family/${owner.id}`} title={memberName(owner)} className={ROW}>
          <MemberAvatar member={owner} className="size-9 text-sm" />
          <span className="min-w-0 max-lg:sr-only">
            <span className="block truncate font-semibold">{memberName(owner)}</span>{' '}
            <span className="block truncate text-muted-foreground">
              {labels.relationship(owner)}
            </span>
          </span>
        </Link>
      )}
      <button
        type="button"
        aria-disabled={isSigningOut}
        onClick={() => void handleSignOut()}
        className={ROW}
      >
        {/* As wide as the picture above, so that the texts line up. */}
        <span className="flex justify-center lg:w-9">
          <Icon
            aria-hidden
            size={20}
            strokeWidth={1.75}
            className={isSigningOut ? 'animate-spin' : undefined}
          />
        </span>
        {isSigningOut ? t('auth.signingOut') : t('auth.signOut')}
      </button>
    </div>
  );
}
