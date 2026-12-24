import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { toast } from 'sonner';

import { FormDialog, useCloseRoute } from '@/components/route-dialog';
import { RecordState } from '@/features/system/record-state';

import { useMember } from './api';
import { MemberForm } from './member-form';

export function Component() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const member = useMember(id);
  const close = useCloseRoute('/family');

  return (
    <FormDialog
      title={member.data?.relationship === 'self' ? t('family.editOwn') : t('family.edit')}
      onClose={close}
    >
      <RecordState query={member} missing={t('family.missing')}>
        {(data) => (
          <MemberForm
            member={data}
            onCancel={close}
            onSaved={() => {
              toast.success(t('family.saved'));
              close();
            }}
          />
        )}
      </RecordState>
    </FormDialog>
  );
}
