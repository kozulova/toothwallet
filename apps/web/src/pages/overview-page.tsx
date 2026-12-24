import type { DashboardDto } from '@toothwallet/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import {
  type ActiveFilter,
  DateRangeFilter,
  FilterBar,
  useDateRangeLabel,
} from '@/components/filter-bar';
import { CurrencyTotals } from '@/components/money';
import { PageHeader } from '@/components/page-header';
import { useReturnState } from '@/components/route-dialog';
import { EmptyState, ErrorState, LoadingRows } from '@/components/states';
import { Button } from '@/components/ui/button';
import { MemberFilter } from '@/features/family/member-select';
import { memberName } from '@/features/family/use-member-labels';
import { useEveryone } from '@/features/family/use-members';
import { ActivityList } from '@/features/overview/activity-list';
import { useDashboard } from '@/features/overview/api';
import { MemberSpending } from '@/features/overview/member-spending';
import { SpendingChart } from '@/features/overview/spending-chart';
import { SummaryCard } from '@/features/overview/summary-card';
import { useFilters } from '@/hooks/use-filters';
import { cn } from '@/lib/utils';

const MAX_CURRENCIES = 3;
const FILTERS = ['memberId', 'from', 'to'] as const;
type Filters = Record<(typeof FILTERS)[number], string | undefined>;

export function Component() {
  const { t } = useTranslation();
  const { filters, setFilters, clearFilters, isFiltered } = useFilters(FILTERS);
  const dashboard = useDashboard(filters);
  const { everyone } = useEveryone();
  const rangeLabel = useDateRangeLabel()(filters);
  const member = everyone.find(({ id }) => id === filters.memberId);
  const isNew =
    !isFiltered &&
    dashboard.data &&
    dashboard.data.visitCount === 0 &&
    dashboard.data.totalsByCurrency.length === 0;

  const active: ActiveFilter[] = [];
  if (filters.memberId) {
    active.push({
      key: 'memberId',
      label: member ? memberName(member) : t('family.member'),
      onRemove: () => setFilters({ memberId: undefined }),
    });
  }
  if (rangeLabel) {
    active.push({
      key: 'dates',
      label: rangeLabel,
      onRemove: () => setFilters({ from: undefined, to: undefined }),
    });
  }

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
        <>
          <div className="max-w-xl">
            <FilterBar active={active} onClear={clearFilters}>
              <MemberFilter
                value={filters.memberId}
                onValueChange={(memberId) => setFilters({ memberId })}
              />
              <DateRangeFilter from={filters.from} to={filters.to} onRangeChange={setFilters} />
            </FilterBar>
          </div>
          <Dashboard data={dashboard.data} filters={filters} />
        </>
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

function Dashboard({ data, filters }: { data: DashboardDto; filters: Filters }) {
  const { t } = useTranslation();
  const state = useReturnState();
  const { isShared } = useEveryone();
  const { totalsByCurrency, currentYear } = data;
  const hasPeriod = Boolean(filters.from ?? filters.to);
  const isFiltered = hasPeriod || Boolean(filters.memberId);

  const { memberId, ...dates } = filters;
  const period = definedOnly(dates);
  // The other pages know the same filters.
  const search = new URLSearchParams(definedOnly({ memberId, ...dates })).toString();
  const withFilters = (path: string) => (search ? `${path}?${search}` : path);

  if (isFiltered && data.visitCount === 0 && totalsByCurrency.length === 0) {
    return <EmptyState description={t('overview.nothing')} />;
  }

  return (
    <div className="flex flex-col gap-8 lg:gap-12">
      <div
        className={cn(
          'grid grid-cols-2 gap-3 md:grid-cols-4 lg:gap-4',
          hasPeriod ? 'lg:grid-cols-[2fr_1fr_1fr]' : 'lg:grid-cols-[1.6fr_1.6fr_1fr_1fr]',
        )}
      >
        <SummaryCard
          label={t(isFiltered ? 'expenses.totalFiltered' : 'overview.totalSpent')}
          to={withFilters('/expenses')}
          className={cn('col-span-2 lg:col-span-1', hasPeriod && 'md:col-span-4')}
        >
          <Totals totals={totalsByCurrency} />
        </SummaryCard>
        {/* Next to a chosen period, another one would only confuse. */}
        {!hasPeriod && (
          <SummaryCard
            label={t('overview.spentInYear', { year: currentYear.year })}
            to={`/expenses?${new URLSearchParams({
              ...definedOnly({ memberId }),
              from: `${currentYear.year}-01-01`,
              to: `${currentYear.year}-12-31`,
            })}`}
            className="col-span-2 lg:col-span-1"
          >
            <Totals totals={currentYear.totalsByCurrency} />
          </SummaryCard>
        )}
        <SummaryCard
          label={t('overview.dentalVisits')}
          to={withFilters('/history')}
          className="md:col-span-2 lg:col-span-1"
        >
          {t('visits.count', { count: data.visitCount })}
        </SummaryCard>
        <SummaryCard
          label={t('sections.clinics.title')}
          to="/clinics"
          className="md:col-span-2 lg:col-span-1"
        >
          {t('clinics.count', { count: data.clinicCount })}
        </SummaryCard>
      </div>

      {isShared && !memberId && totalsByCurrency.length > 0 && (
        <section aria-labelledby="by-member">
          <h2 id="by-member" className="mb-1 text-lg font-semibold">
            {t('overview.byMember')}
          </h2>
          <MemberSpending totals={data.byMember} search={period} />
        </section>
      )}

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
            hasPeriod={hasPeriod}
          />
        )}
      </section>

      <section aria-labelledby="activity">
        <div className="mb-1 flex items-baseline justify-between gap-4">
          <h2 id="activity" className="text-lg font-semibold">
            {t('overview.recentActivity')}
          </h2>
          <Link
            to={withFilters('/history')}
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

function Totals({ totals }: { totals: DashboardDto['totalsByCurrency'] }) {
  const { t } = useTranslation();
  const hidden = totals.length - MAX_CURRENCIES;
  if (totals.length === 0) {
    return <span className="text-base font-normal">{t('expenses.none')}</span>;
  }

  return (
    <>
      <CurrencyTotals totals={totals} max={MAX_CURRENCIES} />
      {hidden > 0 && (
        <span className="text-sm font-medium text-primary">
          {t('overview.moreCurrencies', { count: hidden })}
        </span>
      )}
    </>
  );
}

const definedOnly = (values: Record<string, string | undefined>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(values).filter((entry): entry is [string, string] => Boolean(entry[1])),
  );
