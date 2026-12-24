import type { FamilyDto, FamilyMemberDto, MemberReferenceDto } from '@toothwallet/shared';
import { useTranslation } from 'react-i18next';

import { useArchivedMembers, useFamily } from './api';
import { memberName } from './use-member-labels';

/**
 * Everyone who can have records, archived members last. While there is only one person, the app does
 * not mention members at all.
 */
export function useEveryone() {
  const active = useFamily().data?.members ?? [];
  const archived = useArchivedMembers().data ?? [];
  const everyone: FamilyMemberDto[] = [...active, ...archived];
  return { everyone, isShared: everyone.length > 1 };
}

/** Names the member of a record. Returns nothing while there is only one person. */
export function useMemberName() {
  const { t } = useTranslation();
  const { isShared } = useEveryone();

  return (member: MemberReferenceDto): string | undefined => {
    if (!isShared) return undefined;
    const name = memberName(member);
    return member.isArchived ? t('family.nameArchived', { name }) : name;
  };
}

/** The one a new record is about if there is no choice. Otherwise the user has to say it. */
export const onlyMemberId = ({ members }: FamilyDto): string | undefined =>
  members.length === 1 ? members[0]?.id : undefined;

/** The owner comes first, and always exists. */
export const ownerId = ({ members }: FamilyDto): string => members[0]?.id ?? '';
