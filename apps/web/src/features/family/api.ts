import { useQuery } from '@tanstack/react-query';
import {
  type FamilyMemberDto,
  familyMemberListSchema,
  familyMemberSchema,
  familySchema,
  type UpdateFamilyInput,
  type UpdateFamilyMemberInput,
} from '@toothwallet/shared';

import { useRecordMutation } from '@/hooks/use-record-mutation';
import { api } from '@/lib/api-client';

const MEMBERS = '/families/me/members';

/** The family with its active members, the owner first. */
export function useFamily() {
  return useQuery({
    queryKey: ['family'],
    queryFn: ({ signal }) => api.get('/families/me', familySchema, {}, signal),
  });
}

export function useArchivedMembers() {
  return useQuery({
    queryKey: ['family-members', 'archived'],
    queryFn: async ({ signal }) =>
      (await api.get(MEMBERS, familyMemberListSchema, { archived: true }, signal)).items,
  });
}

export function useMember(id: string) {
  return useQuery({
    queryKey: ['family-members', 'detail', id],
    queryFn: ({ signal }) => api.get(`${MEMBERS}/${id}`, familyMemberSchema, {}, signal),
  });
}

export function useRenameFamily() {
  return useRecordMutation((input: UpdateFamilyInput) =>
    api.patch('/families/me', familySchema, input),
  );
}

export function useSaveMember(id?: string) {
  return useRecordMutation((input: UpdateFamilyMemberInput) =>
    id
      ? api.patch(`${MEMBERS}/${id}`, familyMemberSchema, input)
      : api.post(MEMBERS, familyMemberSchema, input),
  );
}

export function useArchiveMember() {
  return useRecordMutation(({ id }: FamilyMemberDto) => api.delete(`${MEMBERS}/${id}`), {
    removes: ({ id }) => ['family-members', 'detail', id],
  });
}

export function useRestoreMember() {
  return useRecordMutation(({ id }: FamilyMemberDto) =>
    api.post(`${MEMBERS}/${id}/restore`, familyMemberSchema, undefined),
  );
}
