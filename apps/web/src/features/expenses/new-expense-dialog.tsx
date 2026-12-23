import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';

import { FormDialog, useCloseRoute } from '@/components/route-dialog';
import { RecordState } from '@/features/system/record-state';
import { useVisit } from '@/features/visits/api';

import { ExpenseForm } from './expense-form';

export function Component() {
  const { t } = useTranslation();
  const close = useCloseRoute('/expenses');
  const [parameters] = useSearchParams();
  const visitId = parameters.get('visitId');
  const actions = {
    onCancel: close,
    onSaved: () => {
      toast.success(t('expenses.saved'));
      close();
    },
  };

  return (
    <FormDialog title={t('actions.addExpense')} onClose={close}>
      {visitId ? <LinkedForm visitId={visitId} {...actions} /> : <ExpenseForm {...actions} />}
    </FormDialog>
  );
}

function LinkedForm({
  visitId,
  ...actions
}: {
  visitId: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const visit = useVisit(visitId);

  return (
    <RecordState query={visit} missing={t('visits.missing')}>
      {(data) => <ExpenseForm visit={data} {...actions} />}
    </RecordState>
  );
}
