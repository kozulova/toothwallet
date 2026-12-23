import { useQuery } from '@tanstack/react-query';
import { healthReportSchema } from '@toothwallet/shared';

const POLL_INTERVAL_MS = 5_000;

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: async ({ signal }) => {
      // 503 is an expected answer here: it carries the same report.
      const response = await fetch('/api/v1/health', { signal });
      return healthReportSchema.parse(await response.json());
    },
    refetchInterval: POLL_INTERVAL_MS,
    retry: 1,
  });
}
