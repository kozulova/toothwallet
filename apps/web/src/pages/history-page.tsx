import { PERMANENT_TEETH, PRIMARY_TEETH, TREATMENT_TYPES } from '@toothwallet/domain';
import type { VisitDto } from '@toothwallet/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import {
  type ActiveFilter,
  DateRangeFilter,
  FilterBar,
  FilterSelect,
  useDateRangeLabel,
} from '@/components/filter-bar';
import { ShowMore } from '@/components/list-parts';
import { EmptyState, ErrorState, LoadingRows } from '@/components/states';
import { Button } from '@/components/ui/button';
import { useClinics } from '@/features/clinics/api';
import { MemberFilter } from '@/features/family/member-select';
import { memberName } from '@/features/family/use-member-labels';
import { useEveryone } from '@/features/family/use-members';
import { useVisits } from '@/features/visits/api';
import { DeleteVisit } from '@/features/visits/delete-visit';
import { HistoryHeader } from '@/features/visits/history-header';
import { VisitCard } from '@/features/visits/visit-card';
import { useFilters } from '@/hooks/use-filters';
import { useLabels } from '@/hooks/use-labels';

const FILTERS = ['memberId', 'from', 'to', 'clinicId', 'treatmentType', 'toothNumber'] as const;
const SIDES = ['upperRight', 'upperLeft', 'lowerLeft', 'lowerRight'] as const;
const TEETH_BY_SIDE = [PERMANENT_TEETH, PRIMARY_TEETH].flatMap((teeth) =>
  SIDES.map((side, index) => ({
    side,
    isPrimary: teeth === PRIMARY_TEETH,
    teeth: teeth.slice((index * teeth.length) / 4, ((index + 1) * teeth.length) / 4),
  })),
);

export function Component() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { everyone } = useEveryone();
  const { filters, setFilters, clearFilters, isFiltered } = useFilters(FILTERS);
  const visits = useVisits(filters);
  const clinics = useClinics().data ?? [];
  const rangeLabel = useDateRangeLabel()(filters);
  const [deleted, setDeleted] = useState<VisitDto>();
  const treatment = TREATMENT_TYPES.find((type) => type === filters.treatmentType);
  const tooth = Number(filters.toothNumber);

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
        [
          'clinicId',
          filters.clinicId &&
            (clinics.find(({ id }) => id === filters.clinicId)?.name ?? t('expenses.clinic')),
        ],
        ['treatmentType', treatment && labels.treatment(treatment)],
        ['toothNumber', filters.toothNumber && t('history.tooth', { tooth })],
      ] as const
    ).map(([key, label]) => ({ key, label, onRemove: () => setFilters({ [key]: undefined }) })),
  ].filter((filter): filter is ActiveFilter => Boolean(filter.label));

  const isEmpty = visits.isSuccess && visits.totalItems === 0;

  return (
    <>
      <HistoryHeader />
      {isEmpty && !isFiltered ? (
        <EmptyState
          description={t('history.empty')}
          actions={
            <Button asChild>
              <Link to="/visits/new">{t('actions.addVisit')}</Link>
            </Button>
          }
        />
      ) : (
        <>
          <FilterBar active={active} onClear={clearFilters}>
            <MemberFilter
              value={filters.memberId}
              onValueChange={(memberId) => setFilters({ memberId })}
            />
            <DateRangeFilter from={filters.from} to={filters.to} onRangeChange={setFilters} />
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
              label={t('history.treatment')}
              value={filters.treatmentType}
              onValueChange={(treatmentType) => setFilters({ treatmentType })}
            >
              {TREATMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {labels.treatment(type)}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label={t('history.toothLabel')}
              value={filters.toothNumber}
              onValueChange={(toothNumber) => setFilters({ toothNumber })}
            >
              {TEETH_BY_SIDE.map(({ side, isPrimary, teeth }) => (
                <optgroup
                  key={teeth[0]}
                  label={
                    isPrimary
                      ? t('teeth.babySide', { side: t(`teeth.sides.${side}`).toLowerCase() })
                      : t(`teeth.sides.${side}`)
                  }
                >
                  {teeth.map((number) => (
                    <option key={number} value={number}>
                      {labels.tooth(number)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </FilterSelect>
          </FilterBar>

          {visits.isPending ? (
            <LoadingRows rows={4} className="h-28" />
          ) : visits.isError ? (
            <ErrorState onRetry={() => void visits.refetch()} />
          ) : isEmpty ? (
            <EmptyState
              description={t('history.noResults')}
              actions={
                <Button variant="outline" onClick={clearFilters}>
                  {t('filters.clear')}
                </Button>
              }
            />
          ) : (
            <>
              <p role="status" className="mb-4 text-sm text-muted-foreground">
                {t('visits.count', { count: visits.totalItems })}
              </p>
              {groupByYear(visits.items).map(({ year, items }) => (
                <section key={year} aria-labelledby={`year-${year}`} className="mb-8">
                  <h2 id={`year-${year}`} className="mb-3 text-lg font-semibold">
                    {year}
                  </h2>
                  <ul className="flex flex-col gap-3">
                    {items.map((visit) => (
                      <li key={visit.id}>
                        <VisitCard visit={visit} onDelete={() => setDeleted(visit)} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              <ShowMore {...visits} />
            </>
          )}
        </>
      )}
      {deleted && <DeleteVisit visit={deleted} onClose={() => setDeleted(undefined)} />}
    </>
  );
}

/** Visits arrive sorted by date, so each year is one run. */
function groupByYear(visits: VisitDto[]): { year: string; items: VisitDto[] }[] {
  const groups: { year: string; items: VisitDto[] }[] = [];
  for (const visit of visits) {
    const year = visit.visitDate.slice(0, 4);
    const last = groups.at(-1);
    if (last?.year === year) last.items.push(visit);
    else groups.push({ year, items: [visit] });
  }
  return groups;
}
