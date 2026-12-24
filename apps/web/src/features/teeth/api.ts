import { useQuery } from '@tanstack/react-query';
import { toothHistorySchema, toothOverviewSchema } from '@toothwallet/shared';

import { usePagedList } from '@/hooks/use-paged-list';
import { api } from '@/lib/api-client';

/** Teeth always belong to one person. */
export function useToothOverview(memberId: string) {
  return useQuery({
    queryKey: ['teeth', 'overview', memberId],
    queryFn: async ({ signal }) =>
      (await api.get('/teeth', toothOverviewSchema, { memberId }, signal)).items,
  });
}

export const useToothHistory = (toothNumber: number, memberId: string) =>
  usePagedList(`/teeth/${toothNumber}/history`, toothHistorySchema, { memberId });
