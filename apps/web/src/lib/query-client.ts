import { QueryClient } from '@tanstack/react-query';

import { ApiError } from './api-client';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        // An answer such as "not found" will not change by asking again.
        retry: (failures, error) => !(error instanceof ApiError && error.problem) && failures < 1,
      },
    },
  });
}
