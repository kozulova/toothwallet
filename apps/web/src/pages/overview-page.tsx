import type { DashboardDto } from '@toothwallet/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { CurrencyTotals } from '@/components/money';
import { PageHeader } from '@/components/page-header';
import { useReturnState } from '@/components/route-dialog';
import { EmptyState, ErrorState, LoadingRows } from '@/components/states';
import { Button } from '@/components/ui/button';
import { ActivityList } from '@/features/overview/activity-list';
import { useDashboard } from '@/features/overview/api';
import { SpendingChart } from '@/features/overview/spending-chart';
import { SummaryCard } from '@/features/overview/summary-card';

const MAX_CURRENCIES = 3;

export function Component() {
  const { t } = useTranslation();
  const dashboard = useDashboard();
  const isNew =
    dashboard.data &&
    dashboard.data.visitCount === 0 &&
    dashboard.data.totalsByCurrency.length === 0;

  return (
    <>
      <PageHeader
        title={t('sections.overview.title')}
        subtitle={t('sections.overview.subtitle')}
        actions={!isNew && <QuickActions />}
      />
      {dashboard.isPending ? (
        <LoadingRows />
      ) : dashboard.isError ? (
        <ErrorState onRetry={() => void dashboard.refetch()} />
      ) : isNew ? (
        <Welcome />
      ) : (
        <Dashboard data={dashboard.data} />
      )}
    </>
  );
}

function QuickActions() {
  const { t } = useTranslation();
  const state = useReturnState();

  return (
    <>
      <Button asChild>
        <Link to="/visits/new" state={state}>
          {t('actions.addVisit')}
        </Link>
      </Button>
      <Button asChild variant="outline">
        <Link to="/expenses/new" state={state}>
          {t('actions.addExpense')}
        </Link>
      </Button>
      <Button asChild variant="link" className="hidden md:inline-flex">
        <Link to="/history">{t('overview.viewHistory')}</Link>
      </Button>
    </>
  );
}

function Welcome() {
  const { t } = useTranslation();
  const state = useReturnState();

  return (
    <EmptyState
      title={t('overview.welcomeTitle')}
      description={t('overview.welcome')}
      actions={
        <>
          <Button asChild>
            <Link to="/visits/new" state={state}>
              {t('overview.firstVisit')}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/expenses/new" state={state}>
              {t('overview.firstExpense')}
            </Link>
          </Button>
        </>
      }
    />
  );
}

function Dashboard({ data }: { data: DashboardDto }) {
  const { t } = useTranslation();
  const state = useReturnState();
  const { totalsByCurrency } = data;
  const hidden = totalsByCurrency.length - MAX_CURRENCIES;

  return (
    <div className="flex flex-col gap-8 lg:gap-12">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:gap-4">
        <SummaryCard label={t('overview.totalSpent')} to="/expenses" className="col-span-2">
          {totalsByCurrency.length === 0 ? (
            <span className="text-base font-normal">{t('expenses.noneYet')}</span>
          ) : (
            <CurrencyTotals totals={totalsByCurrency} max={MAX_CURRENCIES} />
          )}
          {hidden > 0 && (
            <span className="text-sm font-medium text-primary">
              {t('overview.moreCurrencies', { count: hidden })}
            </span>
          )}
        </SummaryCard>
        <SummaryCard label={t('overview.dentalVisits')} to="/history">
          {t('visits.count', { count: data.visitCount })}
        </SummaryCard>
        <SummaryCard label={t('sections.clinics.title')} to="/clinics">
          {t('clinics.count', { count: data.clinicCount })}
        </SummaryCard>
      </div>

      <section aria-labelledby="spending">
        <h2 id="spending" className="mb-3 text-lg font-semibold">
          {t('overview.spending')}
        </h2>
        {totalsByCurrency.length === 0 ? (
          <EmptyState
            description={t('overview.noExpenses')}
            actions={
              <Button asChild variant="outline">
                <Link to="/expenses/new" state={state}>
                  {t('actions.addExpense')}
                </Link>
              </Button>
            }
          />
        ) : (
          <SpendingChart
            data={data.monthlySpending}
            currencies={totalsByCurrency.map(({ currency }) => currency)}
          />
        )}
      </section>

      <section aria-labelledby="activity">
        <div className="mb-1 flex items-baseline justify-between gap-4">
          <h2 id="activity" className="text-lg font-semibold">
            {t('overview.recentActivity')}
          </h2>
          <Link
            to="/history"
            className="flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {t('overview.viewHistory')}
          </Link>
        </div>
        <ActivityList items={data.recentActivity} />
      </section>
    </div>
  );
}
