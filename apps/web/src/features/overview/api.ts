import { useQuery } from '@tanstack/react-query';
import { dashboardSchema } from '@toothwallet/shared';

import { api } from '@/lib/api-client';

export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: ({ signal }) => api.get('/dashboard', dashboardSchema, {}, signal),
  });
}
