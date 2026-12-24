import type { FamilyMemberDto } from '@toothwallet/shared';

import { cn } from '@/lib/utils';

/** The first character, also of names with accents or outside the basic characters. */
const initial = (name: string | null): string => Array.from(name ?? '')[0]?.toUpperCase() ?? '';

/** Initials. There are no pictures of members. The name is always next to it. */
export function MemberAvatar({
  member,
  className,
}: {
  member: FamilyMemberDto;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-soft font-semibold text-primary',
        className,
      )}
    >
      {initial(member.firstName)}
      {initial(member.lastName)}
    </span>
  );
}
