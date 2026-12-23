import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { FormDialog, useCloseRoute } from '@/components/route-dialog';

import { ClinicForm } from './clinic-form';

export function Component() {
  const { t } = useTranslation();
  const close = useCloseRoute('/clinics');

  return (
    <FormDialog title={t('actions.addClinic')} onClose={close}>
      <ClinicForm
        onCancel={close}
        onSaved={() => {
          toast.success(t('clinics.saved'));
          close();
        }}
      />
    </FormDialog>
  );
}
