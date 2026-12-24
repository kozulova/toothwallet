import { ATTACHMENT_KINDS } from '@toothwallet/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type ActiveFilter, FilterBar, FilterSelect } from '@/components/filter-bar';
import { ShowMore } from '@/components/list-parts';
import { EmptyState, ErrorState, LoadingRows } from '@/components/states';
import { Button } from '@/components/ui/button';
import { MemberFilter } from '@/features/family/member-select';
import { memberName } from '@/features/family/use-member-labels';
import { useEveryone } from '@/features/family/use-members';
import { AddFilesDialog } from '@/features/files/add-files-dialog';
import { useFiles } from '@/features/files/api';
import { FileList } from '@/features/files/file-list';
import { HistoryHeader } from '@/features/visits/history-header';
import { useFilters } from '@/hooks/use-filters';
import { useLabels } from '@/hooks/use-labels';

const FILTERS = ['memberId', 'kind', 'linked'] as const;

export function Component() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { everyone } = useEveryone();
  const { filters, setFilters, clearFilters, isFiltered } = useFilters(FILTERS);
  const files = useFiles(filters);
  const [isAdding, setAdding] = useState(false);
  const kind = ATTACHMENT_KINDS.find((name) => name === filters.kind);
  const isEmpty = files.isSuccess && files.totalItems === 0;

  const member = everyone.find(({ id }) => id === filters.memberId);

  const active: ActiveFilter[] = [];
  if (filters.memberId) {
    active.push({
      key: 'memberId',
      label: member ? memberName(member) : t('family.member'),
      onRemove: () => setFilters({ memberId: undefined }),
    });
  }
  if (kind) {
    active.push({
      key: 'kind',
      label: labels.attachmentKind(kind),
      onRemove: () => setFilters({ kind: undefined }),
    });
  }
  if (filters.linked) {
    active.push({
      key: 'linked',
      label: t(filters.linked === 'true' ? 'files.linked' : 'files.notLinked'),
      onRemove: () => setFilters({ linked: undefined }),
    });
  }
  const addFile = (
    <Button variant="outline" onClick={() => setAdding(true)}>
      {t('files.add')}
    </Button>
  );

  return (
    <>
      <HistoryHeader />
      {isEmpty && !isFiltered ? (
        <EmptyState description={t('files.empty')} actions={addFile} />
      ) : (
        <>
          <div className="mb-4">{addFile}</div>
          <FilterBar active={active} onClear={clearFilters}>
            <MemberFilter
              value={filters.memberId}
              onValueChange={(memberId) => setFilters({ memberId })}
            />
            <FilterSelect
              label={t('files.kind')}
              value={filters.kind}
              onValueChange={(value) => setFilters({ kind: value })}
            >
              {ATTACHMENT_KINDS.map((name) => (
                <option key={name} value={name}>
                  {labels.attachmentKind(name)}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label={t('files.link')}
              value={filters.linked}
              onValueChange={(linked) => setFilters({ linked })}
            >
              <option value="true">{t('files.linked')}</option>
              <option value="false">{t('files.notLinked')}</option>
            </FilterSelect>
          </FilterBar>
          {files.isPending ? (
            <LoadingRows rows={5} className="h-14" />
          ) : files.isError ? (
            <ErrorState onRetry={() => void files.refetch()} />
          ) : isEmpty ? (
            <EmptyState
              description={t('files.noResults')}
              actions={
                <Button variant="outline" onClick={clearFilters}>
                  {t('filters.clear')}
                </Button>
              }
            />
          ) : (
            <>
              <FileList files={files.items} />
              <ShowMore {...files} />
            </>
          )}
        </>
      )}
      {isAdding && <AddFilesDialog onClose={() => setAdding(false)} />}
    </>
  );
}
