import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { PageHeader } from '@/components/page-header';
import { EmptyState, ErrorState, LoadingRows } from '@/components/states';
import { ApiError } from '@/lib/api-client';

/** Loading, error and "no longer exists" for one record. */
export function RecordState<T>({
  query,
  title,
  missing,
  missingAction,
  children,
}: {
  query: UseQueryResult<T>;
  /** Heading of the page while there is no record to name it. Leave out inside a dialog. */
  title?: string;
  missing: string;
  missingAction?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return children(query.data);
  if (query.error instanceof ApiError && query.error.isNotFound) {
    return (
      <>
        {title && <PageHeader title={title} />}
        <EmptyState description={missing} actions={missingAction} />
      </>
    );
  }
  if (query.isError) {
    return (
      <>
        {title && <PageHeader title={title} />}
        <ErrorState onRetry={() => void query.refetch()} />
      </>
    );
  }
  return <LoadingRows />;
}
