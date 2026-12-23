import { isPermanentTooth, toothName } from '@toothwallet/domain';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { ShowMore } from '@/components/list-parts';
import { PageHeader } from '@/components/page-header';
import { EmptyState, ErrorState, LoadingRows } from '@/components/states';
import { useToothHistory } from '@/features/teeth/api';
import { useLabels } from '@/hooks/use-labels';

import { NotFoundPage } from './not-found-page';

export function Component() {
  const toothNumber = Number(useParams().toothNumber);
  return isPermanentTooth(toothNumber) ? (
    <ToothHistory toothNumber={toothNumber} />
  ) : (
    <NotFoundPage />
  );
}

function ToothHistory({ toothNumber }: { toothNumber: number }) {
  const { t } = useTranslation();
  const labels = useLabels();
  const history = useToothHistory(toothNumber);

  return (
    <>
      <PageHeader
        title={`${toothNumber}, ${toothName(toothNumber)}`}
        backTo={{ to: '/history/teeth', label: t('history.teeth') }}
      />
      {history.isPending ? (
        <LoadingRows className="h-20" />
      ) : history.isError ? (
        <ErrorState onRetry={() => void history.refetch()} />
      ) : history.items.length === 0 ? (
        <EmptyState description={t('teeth.noHistory')} />
      ) : (
        <ol className="flex flex-col gap-3">
          {history.items.map((visit) => (
            <li
              key={visit.visitId}
              className="relative rounded-lg bg-card p-4 hover:bg-accent lg:p-6"
            >
              <Link
                to={`/visits/${visit.visitId}`}
                className="text-sm text-muted-foreground after:absolute after:inset-0"
              >
                {labels.date(visit.visitDate)}
              </Link>
              {visit.treatments.map((treatment) => (
                <div key={treatment.id} className="mt-1">
                  <p className="font-semibold">{labels.treatment(treatment.type)}</p>
                  {treatment.description && (
                    <p className="wrap-anywhere">{treatment.description}</p>
                  )}
                </div>
              ))}
              <p className="mt-1 text-sm text-muted-foreground">
                {[visit.clinic?.name ?? t('clinics.none'), visit.dentist?.name]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </li>
          ))}
        </ol>
      )}
      <ShowMore {...history} />
    </>
  );
}
