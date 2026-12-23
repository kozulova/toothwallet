import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import type { PageOf } from '@toothwallet/shared';
import type { ZodType } from 'zod';

import { api, type QueryParameters } from '@/lib/api-client';

/** A list that grows with "Show more". Keeps the old results visible while filters change. */
export function usePagedList<Item>(
  path: string,
  schema: ZodType<PageOf<Item>>,
  query: QueryParameters,
) {
  const result = useInfiniteQuery({
    queryKey: [path, 'list', query],
    queryFn: ({ pageParam, signal }) =>
      api.get(path, schema, { ...query, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: ({ page, pageSize, totalItems }) =>
      page * pageSize < totalItems ? page + 1 : undefined,
    placeholderData: keepPreviousData,
  });

  return {
    ...result,
    items: result.data?.pages.flatMap(({ items }) => items) ?? [],
    totalItems: result.data?.pages[0]?.totalItems ?? 0,
  };
}
