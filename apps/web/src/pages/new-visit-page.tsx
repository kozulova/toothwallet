import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';

import { PageHeader } from '@/components/page-header';
import { useCloseRoute } from '@/components/route-dialog';
import { VisitForm } from '@/features/visits/visit-form';

export function Component() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const close = useCloseRoute('/history');

  return (
    <div className="flex w-full max-w-3xl grow flex-col">
      <PageHeader title={t('visits.add')} />
      <VisitForm
        onCancel={close}
        onSaved={({ id }) => {
          toast.success(t('visits.saved'));
          void navigate(`/visits/${id}`, { replace: true });
        }}
      />
    </div>
  );
}
