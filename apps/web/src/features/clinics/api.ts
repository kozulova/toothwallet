import { useQuery } from '@tanstack/react-query';
import {
  type ClinicDto,
  clinicPageSchema,
  clinicSchema,
  type CreateClinicInput,
  MAX_PAGE_SIZE,
} from '@toothwallet/shared';

import { useRecordMutation } from '@/hooks/use-record-mutation';
import { api } from '@/lib/api-client';

/** All clinics by name. One person does not have more than one page of them. */
export function useClinics() {
  return useQuery({
    queryKey: ['clinics', 'list'],
    queryFn: async ({ signal }) =>
      (await api.get('/clinics', clinicPageSchema, { pageSize: MAX_PAGE_SIZE }, signal)).items,
  });
}

export function useClinic(id: string) {
  return useQuery({
    queryKey: ['clinics', 'detail', id],
    queryFn: ({ signal }) => api.get(`/clinics/${id}`, clinicSchema, {}, signal),
  });
}

export function useSaveClinic(id?: string) {
  return useRecordMutation((input: CreateClinicInput) =>
    id
      ? api.patch(`/clinics/${id}`, clinicSchema, input)
      : api.post('/clinics', clinicSchema, input),
  );
}

export function useDeleteClinic() {
  return useRecordMutation(({ id }: ClinicDto) => api.delete(`/clinics/${id}`), {
    removes: ({ id }) => ['clinics', 'detail', id],
  });
}
