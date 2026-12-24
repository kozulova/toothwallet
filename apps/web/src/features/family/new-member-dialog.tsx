import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { FormDialog, useCloseRoute } from '@/components/route-dialog';

import { MemberForm } from './member-form';
import { memberName } from './use-member-labels';

export function Component() {
  const { t } = useTranslation();
  const close = useCloseRoute('/family');

  return (
    <FormDialog title={t('actions.addMember')} onClose={close}>
      <MemberForm
        onCancel={close}
        onSaved={(member) => {
          toast.success(t('family.added', { name: memberName(member) }));
          close();
        }}
      />
    </FormDialog>
  );
}
