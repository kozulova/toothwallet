import type { VisitDto } from '@toothwallet/shared';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { useLabels } from '@/hooks/use-labels';

import { useDeleteVisit } from './api';

interface DeleteVisitProps {
  visit: Pick<VisitDto, 'id' | 'visitDate' | 'expenseCount' | 'attachmentCount'>;
  onClose: () => void;
  onDeleted?: () => void;
}

/** Says exactly what is kept, because there is no undo. */
export function DeleteVisit({ visit, onClose, onDeleted }: DeleteVisitProps) {
  const { t } = useTranslation();
  const labels = useLabels();
  const remove = useDeleteVisit();
  const kept = [
    visit.expenseCount > 0 && t('expenses.count', { count: visit.expenseCount }),
    visit.attachmentCount > 0 && t('files.count', { count: visit.attachmentCount }),
  ].filter(Boolean);

  return (
    <ConfirmDialog
      title={t('visits.deleteTitle', { date: labels.date(visit.visitDate) })}
      description={[
        kept.length > 0 && t('visits.keeps', { records: kept.join(` ${t('and')} `) }),
        t('cannotUndo'),
      ]
        .filter(Boolean)
        .join(' ')}
      confirmLabel={t('visits.delete')}
      onClose={onClose}
      onConfirm={async () => {
        await remove.mutateAsync(visit);
        toast.success(t('visits.deleted'));
        onClose();
        onDeleted?.();
      }}
    />
  );
}
