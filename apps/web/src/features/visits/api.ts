import { useQuery } from '@tanstack/react-query';
import {
  dentistListSchema,
  MAX_PAGE_SIZE,
  type UpdateVisitInput,
  visitDetailSchema,
  type VisitDto,
  visitPageSchema,
} from '@toothwallet/shared';

import { usePagedList } from '@/hooks/use-paged-list';
import { useRecordMutation } from '@/hooks/use-record-mutation';
import { api, type QueryParameters } from '@/lib/api-client';

export const useVisits = (filters: QueryParameters) =>
  usePagedList('/visits', visitPageSchema, filters);

/** The newest visits, to choose one from. For an older one, start from its own page. */
export function useVisitChoices() {
  return useQuery({
    queryKey: ['visits', 'choices'],
    queryFn: async ({ signal }) =>
      (await api.get('/visits', visitPageSchema, { pageSize: MAX_PAGE_SIZE }, signal)).items,
  });
}

export function useVisit(id: string) {
  return useQuery({
    queryKey: ['visits', 'detail', id],
    queryFn: ({ signal }) => api.get(`/visits/${id}`, visitDetailSchema, {}, signal),
  });
}

export function useDentists() {
  return useQuery({
    queryKey: ['visits', 'dentists'],
    queryFn: async ({ signal }) =>
      (await api.get('/dentists', dentistListSchema, {}, signal)).items,
  });
}

export function useSaveVisit(id?: string) {
  return useRecordMutation((input: UpdateVisitInput) =>
    id
      ? api.patch(`/visits/${id}`, visitDetailSchema, input)
      : api.post('/visits', visitDetailSchema, input),
  );
}

export function useDeleteVisit() {
  return useRecordMutation(({ id }: Pick<VisitDto, 'id'>) => api.delete(`/visits/${id}`), {
    removes: ({ id }) => ['visits', 'detail', id],
  });
}
