import { isTooth } from '@toothwallet/domain';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';

import { ShowMore } from '@/components/list-parts';
import { PageHeader } from '@/components/page-header';
import { EmptyState, ErrorState, LoadingRows } from '@/components/states';
import { FamilyState } from '@/features/family/family-state';
import { memberName } from '@/features/family/use-member-labels';
import { ownerId, useEveryone } from '@/features/family/use-members';
import { useToothHistory } from '@/features/teeth/api';
import { toothName } from '@/lib/format';
import { useLabels } from '@/hooks/use-labels';

import { NotFoundPage } from './not-found-page';

export function Component() {
  const toothNumber = Number(useParams().toothNumber);
  const memberId = useSearchParams()[0].get('memberId');
  if (!isTooth(toothNumber)) return <NotFoundPage />;

  return (
    <FamilyState>
      {(family) => (
        <ToothHistory toothNumber={toothNumber} memberId={memberId ?? ownerId(family)} />
      )}
    </FamilyState>
  );
}

function ToothHistory({ toothNumber, memberId }: { toothNumber: number; memberId: string }) {
  const { t } = useTranslation();
  const labels = useLabels();
  const history = useToothHistory(toothNumber, memberId);
  const { everyone, isShared } = useEveryone();
  const member = isShared && everyone.find(({ id }) => id === memberId);

  return (
    <>
      <PageHeader
        title={`${toothNumber}, ${toothName(toothNumber)}`}
        subtitle={member && memberName(member)}
        backTo={{ to: `/history/teeth?memberId=${memberId}`, label: t('history.teeth') }}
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
