import type { VisitDto } from '@toothwallet/shared';
import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';

import { Combobox } from '@/components/combobox';
import type { ControlProps } from '@/components/form';
import { useMemberName } from '@/features/family/use-members';
import { useLabels } from '@/hooks/use-labels';

import { useVisitChoices } from './api';

interface VisitComboboxProps extends ControlProps {
  value: string;
  onValueChange: (visitId: string) => void;
  onBlur?: () => void;
  ref?: Ref<HTMLButtonElement>;
  /** The visit that is linked now. It may be too old to be among the choices. */
  linkedVisit?: Pick<VisitDto, 'id' | 'member' | 'visitDate' | 'clinic'>;
}

export function VisitCombobox({ linkedVisit, ...props }: VisitComboboxProps) {
  const { t } = useTranslation();
  const labels = useLabels();
  const visits = useVisitChoices();
  const nameOfMember = useMemberName();
  // Nothing new can be linked to the visit of an archived member.
  const choices = (visits.data ?? []).filter(
    ({ id, member }) => !member.isArchived || id === props.value,
  );
  const nameOf = ({
    member,
    visitDate,
    clinic,
  }: Pick<VisitDto, 'member' | 'visitDate' | 'clinic'>) =>
    [labels.date(visitDate), nameOfMember(member), clinic?.name].filter(Boolean).join(', ');

  return (
    <Combobox
      {...props}
      query={visits}
      emptyLabel={t('expenses.noVisit')}
      searchLabel={t('visits.search')}
      {...(linkedVisit?.id === props.value && { selectedLabel: nameOf(linkedVisit) })}
      groups={[
        {
          options: choices.map((visit) => ({
            value: visit.id,
            label: [
              nameOf(visit),
              visit.treatments.map(({ type }) => labels.treatment(type)).join(', '),
            ]
              .filter(Boolean)
              .join(' · '),
          })),
        },
      ]}
    />
  );
}
