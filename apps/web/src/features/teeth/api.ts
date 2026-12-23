import { useQuery } from '@tanstack/react-query';
import { toothHistorySchema, toothOverviewSchema } from '@toothwallet/shared';

import { usePagedList } from '@/hooks/use-paged-list';
import { api } from '@/lib/api-client';

export function useToothOverview() {
  return useQuery({
    queryKey: ['teeth', 'overview'],
    queryFn: async ({ signal }) => (await api.get('/teeth', toothOverviewSchema, {}, signal)).items,
  });
}

export const useToothHistory = (toothNumber: number) =>
  usePagedList(`/teeth/${toothNumber}/history`, toothHistorySchema, {});
