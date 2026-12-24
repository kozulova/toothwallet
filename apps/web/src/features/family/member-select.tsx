import type { FamilyMemberDto, MemberReferenceDto } from '@toothwallet/shared';
import type { ComponentProps, ReactNode } from 'react';
import { get, useFormContext, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FilterSelect } from '@/components/filter-bar';
import { FormField } from '@/components/form';
import { NativeSelect } from '@/components/ui/native-select';

import { useFamily } from './api';
import { memberName } from './use-member-labels';
import { useEveryone } from './use-members';

/** A choice of active members. `current` stays available, even if archived since. */
export function MemberSelect({
  current,
  ...props
}: Omit<ComponentProps<typeof NativeSelect>, 'children' | 'size'> & {
  current?: MemberReferenceDto | undefined;
}) {
  const { t } = useTranslation();
  const active = useFamily().data?.members ?? [];

  return (
    <NativeSelect {...props}>
      <option value="" disabled>
        {t('forms.choose')}
      </option>
      {active.map((member) => (
        <option key={member.id} value={member.id}>
          {memberName(member)}
        </option>
      ))}
      {current?.isArchived && (
        <option value={current.id}>
          {t('family.nameArchived', { name: memberName(current) })}
        </option>
      )}
    </NativeSelect>
  );
}

/** The field "familyMemberId" of a form. Left out while there is nobody else to choose. */
export function MemberField({
  current,
  help,
}: {
  current?: MemberReferenceDto | undefined;
  help?: ReactNode;
}) {
  const { t } = useTranslation();
  const { register } = useFormContext();
  const { errors } = useFormState();
  const active = useFamily().data?.members ?? [];
  const hasChoice = active.length > 1 || current?.isArchived;
  if (!hasChoice && !get(errors, 'familyMemberId')) return null;

  return (
    <FormField name="familyMemberId" label={t('family.member')} help={help}>
      {(props) => <MemberSelect {...props} {...register('familyMemberId')} current={current} />}
    </FormField>
  );
}

const Options = ({ members }: { members: FamilyMemberDto[] }) => {
  const { t } = useTranslation();
  return members.map((member) => (
    <option key={member.id} value={member.id}>
      {member.archivedAt
        ? t('family.nameArchived', { name: memberName(member) })
        : memberName(member)}
    </option>
  ));
};

/** Limits a list to one member. Archived members can be chosen too, because their records stay. */
export function MemberFilter({
  value,
  onValueChange,
}: {
  value: string | undefined;
  onValueChange: (memberId: string) => void;
}) {
  const { t } = useTranslation();
  const { everyone, isShared } = useEveryone();
  if (!isShared) return null;

  return (
    <FilterSelect label={t('family.member')} value={value} onValueChange={onValueChange}>
      <Options members={everyone} />
    </FilterSelect>
  );
}

/** For what always concerns exactly one person, such as teeth. */
export function OneMemberSelect({
  id,
  value,
  onValueChange,
}: {
  id: string;
  value: string;
  onValueChange: (memberId: string) => void;
}) {
  const { everyone } = useEveryone();

  return (
    <NativeSelect id={id} value={value} onChange={(event) => onValueChange(event.target.value)}>
      <Options members={everyone} />
    </NativeSelect>
  );
}
