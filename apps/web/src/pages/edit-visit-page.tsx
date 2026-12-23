import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';

import { PageHeader } from '@/components/page-header';
import { RecordState } from '@/features/system/record-state';
import { useVisit } from '@/features/visits/api';
import { VisitForm } from '@/features/visits/visit-form';

export function Component() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const visit = useVisit(id);
  const navigate = useNavigate();
  const showVisit = () => void navigate(`/visits/${id}`, { replace: true });

  return (
    <div className="flex w-full max-w-3xl grow flex-col">
      <PageHeader title={t('visits.edit')} />
      <RecordState query={visit} missing={t('visits.missing')}>
        {(data) => (
          <VisitForm
            visit={data}
            onCancel={showVisit}
            onSaved={() => {
              toast.success(t('visits.saved'));
              showVisit();
            }}
          />
        )}
      </RecordState>
    </div>
  );
}
