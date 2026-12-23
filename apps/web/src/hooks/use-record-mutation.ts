import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query';

/**
 * A change to a record. Records appear in many places (lists, totals, teeth), so everything is
 * loaded again afterwards. `removes` names the data of a deleted record, which must not be.
 */
export function useRecordMutation<Variables, Result>(
  mutationFn: (variables: Variables) => Promise<Result>,
  { removes }: { removes?: (variables: Variables) => QueryKey } = {},
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: (_, variables) => {
      if (removes) queryClient.removeQueries({ queryKey: removes(variables) });
      void queryClient.invalidateQueries();
    },
  });
}
