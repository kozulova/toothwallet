import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { dashboardSchema } from '@toothwallet/shared';

import { api, type QueryParameters } from '@/lib/api-client';

export function useDashboard(filters: QueryParameters) {
  return useQuery({
    queryKey: ['dashboard', filters],
    queryFn: ({ signal }) => api.get('/dashboard', dashboardSchema, filters, signal),
    placeholderData: keepPreviousData,
  });
}
