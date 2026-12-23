import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ErrorState, LoadingRows } from '@/components/states';
import { useToothOverview } from '@/features/teeth/api';
import { ToothChart } from '@/features/teeth/tooth-chart';
import { HistoryHeader } from '@/features/visits/history-header';
import { useLabels } from '@/hooks/use-labels';

export function Component() {
  const { t } = useTranslation();
  const labels = useLabels();
  const teeth = useToothOverview();

  return (
    <>
      <HistoryHeader />
      {teeth.isPending ? (
        <LoadingRows rows={1} className="h-64" />
      ) : teeth.isError ? (
        <ErrorState onRetry={() => void teeth.refetch()} />
      ) : (
        <>
          <p className="mb-4 text-muted-foreground">
            {t(teeth.data.length > 0 ? 'teeth.choose' : 'teeth.empty')}
          </p>
          <ToothChart
            mode="overview"
            label={t('teeth.chart')}
            treatmentCounts={
              new Map(
                teeth.data.map(({ toothNumber, treatmentCount }) => [toothNumber, treatmentCount]),
              )
            }
          />
          {teeth.data.length > 0 && (
            <section aria-labelledby="treated-teeth" className="mt-10">
              <h2 id="treated-teeth" className="mb-3 text-lg font-semibold">
                {t('teeth.treated')}
              </h2>
              <ul>
                {teeth.data.map(({ toothNumber, treatmentCount, lastTreatedOn }) => (
                  <li key={toothNumber} className="border-b border-border">
                    <Link
                      to={`/history/teeth/${toothNumber}`}
                      className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 px-2 py-2 hover:bg-card"
                    >
                      <span className="font-semibold">{labels.tooth(toothNumber)}</span>
                      <span className="text-sm text-muted-foreground">
                        {t('teeth.treatments', { count: treatmentCount })} ·{' '}
                        {t('teeth.last', { date: labels.date(lastTreatedOn) })}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
