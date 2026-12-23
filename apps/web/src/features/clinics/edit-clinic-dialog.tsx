import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { toast } from 'sonner';

import { FormDialog, useCloseRoute } from '@/components/route-dialog';
import { RecordState } from '@/features/system/record-state';

import { useClinic } from './api';
import { ClinicForm } from './clinic-form';

export function Component() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const clinic = useClinic(id);
  const close = useCloseRoute('/clinics');

  return (
    <FormDialog title={t('clinics.edit')} onClose={close}>
      <RecordState query={clinic} missing={t('clinics.missing')}>
        {(data) => (
          <ClinicForm
            clinic={data}
            onCancel={close}
            onSaved={() => {
              toast.success(t('clinics.saved'));
              close();
            }}
          />
        )}
      </RecordState>
    </FormDialog>
  );
}
