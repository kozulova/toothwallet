import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { toast } from 'sonner';

import { FormDialog, useCloseRoute } from '@/components/route-dialog';
import { AgentLabel } from '@/features/system/agent-label';
import { RecordState } from '@/features/system/record-state';

import { useExpense } from './api';
import { ExpenseForm } from './expense-form';

export function Component() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const expense = useExpense(id);
  const close = useCloseRoute('/expenses');

  return (
    <FormDialog title={t('expenses.edit')} onClose={close}>
      <RecordState query={expense} missing={t('expenses.missing')}>
        {(data) => (
          <>
            <AgentLabel source={data.source} />
            <ExpenseForm
              expense={data}
              onCancel={close}
              onSaved={() => {
                toast.success(t('expenses.saved'));
                close();
              }}
            />
          </>
        )}
      </RecordState>
    </FormDialog>
  );
}
