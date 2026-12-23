import {
  type AttachmentDto,
  attachmentPageSchema,
  attachmentSchema,
  type UpdateAttachmentInput,
} from '@toothwallet/shared';

import { usePagedList } from '@/hooks/use-paged-list';
import { useRecordMutation } from '@/hooks/use-record-mutation';
import { api, type QueryParameters } from '@/lib/api-client';

export const useFiles = (filters: QueryParameters) =>
  usePagedList('/attachments', attachmentPageSchema, filters);

export const useUpdateFile = (id: string) =>
  useRecordMutation((changes: UpdateAttachmentInput) =>
    api.patch(`/attachments/${id}`, attachmentSchema, changes),
  );

export const useDeleteFile = () =>
  useRecordMutation(({ id }: AttachmentDto) => api.delete(`/attachments/${id}`));

/** Where the browser opens or downloads a file. Only this app can use the address. */
export const fileUrl = (id: string, { download = false } = {}): string =>
  api.url(`/attachments/${id}/content`, { download: download || undefined });
