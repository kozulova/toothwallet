import type { FamilyMemberDto } from '@toothwallet/shared';
import { useTranslation } from 'react-i18next';

import { ageOn, today } from '@/lib/format';

export const memberName = ({
  firstName,
  lastName,
}: Pick<FamilyMemberDto, 'firstName' | 'lastName'>): string =>
  [firstName, lastName].filter(Boolean).join(' ');

/** The first permanent teeth usually appear at about six. */
const BABY_TEETH_UNTIL = 6;

/** Whether the tooth chart starts with baby teeth. Both kinds can always be chosen. */
export const hasBabyTeeth = (member: FamilyMemberDto | undefined): boolean =>
  Boolean(member?.dateOfBirth) && ageOn(today(), member!.dateOfBirth!) < BABY_TEETH_UNTIL;

/** Texts about a family member. */
export function useMemberLabels() {
  const { t } = useTranslation();

  return {
    /** "Account owner" or "Child" */
    relationship: ({ relationship }: FamilyMemberDto) => t(`family.relationships.${relationship}`),
    /** "8 years old", or nothing without a date of birth */
    age: ({ dateOfBirth }: FamilyMemberDto) =>
      dateOfBirth ? t('family.age', { count: ageOn(today(), dateOfBirth) }) : undefined,
  };
}
