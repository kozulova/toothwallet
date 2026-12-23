import type { ClinicReferenceDto } from '@toothwallet/shared';
import type { Ref } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Combobox } from '@/components/combobox';
import type { ControlProps } from '@/components/form';
import { FormDialog } from '@/components/route-dialog';

import { useClinics } from './api';
import { ClinicForm } from './clinic-form';

interface ClinicComboboxProps extends ControlProps {
  value: string;
  onValueChange: (clinicId: string) => void;
  onBlur?: () => void;
  ref?: Ref<HTMLButtonElement>;
  /** The clinic that is saved now. Its name shows even if the list could not be loaded. */
  linkedClinic?: ClinicReferenceDto | null;
  /** Offers to create a clinic without leaving the form. */
  canCreate?: boolean;
}

export function ClinicCombobox({ canCreate = false, linkedClinic, ...props }: ClinicComboboxProps) {
  const { t } = useTranslation();
  const clinics = useClinics();
  const [newName, setNewName] = useState<string>();
  const [created, setCreated] = useState<{ id: string; name: string }>();
  // The list needs a moment to include a clinic that was just created.
  const selectedLabel = [created, linkedClinic].find((clinic) => clinic?.id === props.value)?.name;

  return (
    <>
      <Combobox
        {...props}
        query={clinics}
        groups={[
          {
            options: (clinics.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
          },
        ]}
        emptyLabel={t('clinics.none')}
        {...(selectedLabel && { selectedLabel })}
        searchLabel={canCreate ? t('clinics.searchOrAdd') : t('clinics.search')}
        {...(canCreate && { onCreate: setNewName })}
      />
      {newName !== undefined && (
        <FormDialog title={t('actions.addClinic')} onClose={() => setNewName(undefined)}>
          <ClinicForm
            initialName={newName}
            onCancel={() => setNewName(undefined)}
            onSaved={(clinic) => {
              setCreated(clinic);
              props.onValueChange(clinic.id);
              setNewName(undefined);
            }}
          />
        </FormDialog>
      )}
    </>
  );
}
