import { EXPENSE_CATEGORIES } from '@toothwallet/domain';
import type { ExpenseSummaryDto } from '@toothwallet/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';

import {
  type ActiveFilter,
  DateRangeFilter,
  FilterBar,
  FilterSelect,
  useDateRangeLabel,
} from '@/components/filter-bar';
import { ShowMore } from '@/components/list-parts';
import { CurrencyTotals, MoneyText } from '@/components/money';
import { PageHeader } from '@/components/page-header';
import { useReturnState } from '@/components/route-dialog';
import { EmptyState, ErrorState, LoadingRows } from '@/components/states';
import { Button } from '@/components/ui/button';
import { useClinics } from '@/features/clinics/api';
import { useExpenses, useExpenseSummary } from '@/features/expenses/api';
import { CurrencySwitch } from '@/features/expenses/currency-switch';
import { ExpenseList } from '@/features/expenses/expense-list';
import { MemberFilter } from '@/features/family/member-select';
import { memberName } from '@/features/family/use-member-labels';
import { useEveryone } from '@/features/family/use-members';
import { useFilters } from '@/hooks/use-filters';
import { useLabels } from '@/hooks/use-labels';

const FILTERS = ['memberId', 'from', 'to', 'currency', 'category', 'clinicId', 'linked'] as const;

export function Component() {
  const { t } = useTranslation();
  const labels = useLabels();
  const state = useReturnState();
  const { everyone } = useEveryone();
  const { filters, setFilters, clearFilters, isFiltered } = useFilters(FILTERS);
  const expenses = useExpenses(filters);
  const summary = useExpenseSummary(filters);
  const usedCurrencies = useExpenseSummary().data?.totalsByCurrency ?? [];
  const clinics = useClinics().data ?? [];
  const rangeLabel = useDateRangeLabel()(filters);
  const category = EXPENSE_CATEGORIES.find((name) => name === filters.category);

  const member = everyone.find(({ id }) => id === filters.memberId);

  const active: ActiveFilter[] = [
    {
      key: 'memberId',
      label: filters.memberId && (member ? memberName(member) : t('family.member')),
      onRemove: () => setFilters({ memberId: undefined }),
    },
    {
      key: 'dates',
      label: rangeLabel,
      onRemove: () => setFilters({ from: undefined, to: undefined }),
    },
    ...(
      [
        ['currency', filters.currency],
        ['category', category && labels.category(category)],
        [
          'clinicId',
          filters.clinicId &&
            (clinics.find(({ id }) => id === filters.clinicId)?.name ?? t('expenses.clinic')),
        ],
        [
          'linked',
          filters.linked && t(filters.linked === 'true' ? 'expenses.linked' : 'expenses.notLinked'),
        ],
      ] as const
    ).map(([key, label]) => ({ key, label, onRemove: () => setFilters({ [key]: undefined }) })),
  ].filter((filter): filter is ActiveFilter => Boolean(filter.label));

  const addExpense = (
    <Button asChild>
      <Link to="/expenses/new" state={state}>
        {t('actions.addExpense')}
      </Link>
    </Button>
  );
  const isEmpty = expenses.isSuccess && expenses.totalItems === 0;

  return (
    <>
      <PageHeader
        title={t('sections.expenses.title')}
        subtitle={t('sections.expenses.subtitle')}
        actions={addExpense}
      />

      {isEmpty && !isFiltered ? (
        <EmptyState description={t('expenses.empty')} actions={addExpense} />
      ) : (
        <>
          {summary.data && summary.data.totalsByCurrency.length > 0 && (
            <Summary summary={summary.data} isFiltered={isFiltered} />
          )}
          <FilterBar active={active} onClear={clearFilters}>
            <MemberFilter
              value={filters.memberId}
              onValueChange={(memberId) => setFilters({ memberId })}
            />
            <DateRangeFilter from={filters.from} to={filters.to} onRangeChange={setFilters} />
            <FilterSelect
              label={t('expenses.currency')}
              value={filters.currency}
              onValueChange={(currency) => setFilters({ currency })}
            >
              {usedCurrencies.map(({ currency }) => (
                <option key={currency}>{currency}</option>
              ))}
            </FilterSelect>
            <FilterSelect
              label={t('expenses.category')}
              value={filters.category}
              onValueChange={(value) => setFilters({ category: value })}
            >
              {EXPENSE_CATEGORIES.map((name) => (
                <option key={name} value={name}>
                  {labels.category(name)}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label={t('expenses.clinic')}
              value={filters.clinicId}
              onValueChange={(clinicId) => setFilters({ clinicId })}
            >
              {clinics.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label={t('expenses.linkedVisit')}
              value={filters.linked}
              onValueChange={(linked) => setFilters({ linked })}
            >
              <option value="true">{t('expenses.linked')}</option>
              <option value="false">{t('expenses.notLinked')}</option>
            </FilterSelect>
          </FilterBar>

          {expenses.isPending ? (
            <LoadingRows rows={5} className="h-14" />
          ) : expenses.isError ? (
            <ErrorState onRetry={() => void expenses.refetch()} />
          ) : isEmpty ? (
            <EmptyState
              description={t('expenses.noResults')}
              actions={
                <Button variant="outline" onClick={clearFilters}>
                  {t('filters.clear')}
                </Button>
              }
            />
          ) : (
            <>
              <ExpenseList expenses={expenses.items} />
              <ShowMore {...expenses} />
            </>
          )}
        </>
      )}
      <Outlet />
    </>
  );
}

function Summary({ summary, isFiltered }: { summary: ExpenseSummaryDto; isFiltered: boolean }) {
  const { t } = useTranslation();
  const labels = useLabels();
  const [showsCategories, setShowsCategories] = useState(false);
  const [chosen, setChosen] = useState<string>();
  const currencies = summary.totalsByCurrency.map(({ currency }) => currency);
  const categories = (currency: string) =>
    summary.byCategory.filter((entry) => entry.currency === currency);

  return (
    <section aria-labelledby="total-spent" className="mb-8 rounded-lg bg-card p-4 lg:p-6">
      <h2 id="total-spent" className="text-sm text-muted-foreground">
        {t(isFiltered ? 'expenses.totalFiltered' : 'overview.totalSpent')}
      </h2>
      <CurrencyTotals
        totals={summary.totalsByCurrency}
        className="mt-1 text-[28px]/[34px] font-semibold"
      />
      <Button
        variant="link"
        className="mt-2 px-0"
        aria-expanded={showsCategories}
        onClick={() => setShowsCategories(!showsCategories)}
      >
        {t(showsCategories ? 'expenses.hideCategories' : 'expenses.showCategories')}
      </Button>
      {showsCategories && (
        <CurrencySwitch currencies={currencies} chosen={chosen} onChoose={setChosen}>
          {(currency) => (
            <dl className="mt-3 grid max-w-md grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-sm">
              {categories(currency).map(({ category, total }) => (
                <div key={category} className="contents">
                  <dt>{labels.category(category)}</dt>
                  <dd className="text-right">
                    <MoneyText amount={total} currency={currency} />
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </CurrencySwitch>
      )}
    </section>
  );
}
