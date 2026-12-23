import { useQueryClient } from '@tanstack/react-query';
import {
  type AttachmentKind,
  MAX_FILE_BYTES,
  mimeTypeOfContent,
  mimeTypeOfName,
} from '@toothwallet/domain';
import { attachmentSchema, type ErrorCode, type UploadAttachmentInput } from '@toothwallet/shared';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { api, ApiError, type UploadOptions } from '@/lib/api-client';

export type FileProblem = 'unsupported' | 'mismatch' | 'tooLarge' | 'empty';
export type UploadLink = Omit<UploadAttachmentInput, 'kind'>;

export interface Upload {
  key: string;
  file: File;
  kind: AttachmentKind;
  /** "failed" can be tried again. "rejected" cannot: the file itself is not accepted. */
  status: 'ready' | 'uploading' | 'uploaded' | 'failed' | 'rejected';
  /** From 0 to 1. */
  progress: number;
  problem?: FileProblem;
}

/** The same checks as the API, so a wrong file is noticed when it is chosen. */
async function problemOf(file: File): Promise<FileProblem | undefined> {
  const mimeType = mimeTypeOfName(file.name);
  if (!mimeType) return 'unsupported';
  if (file.size === 0) return 'empty';
  if (file.size > MAX_FILE_BYTES) return 'tooLarge';
  const start = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  return mimeTypeOfContent(start) === mimeType ? undefined : 'mismatch';
}

const PROBLEMS_BY_CODE: Partial<Record<ErrorCode, FileProblem>> = {
  FILE_TOO_LARGE: 'tooLarge',
  UNSUPPORTED_FILE_TYPE: 'mismatch',
};

const canBeSent = ({ status }: Upload) => status === 'ready' || status === 'failed';

/** Sends one file. Never rejects: the result says what happened. */
async function send(
  upload: Upload,
  link: UploadLink,
  { onProgress = () => undefined, signal }: UploadOptions = {},
): Promise<Upload> {
  const form = new FormData();
  // Text fields come first, so the API knows them before the file arrives.
  for (const [name, value] of Object.entries({ kind: upload.kind, ...link })) {
    if (value) form.append(name, value);
  }
  form.append('file', upload.file);

  try {
    await api.upload('/attachments', attachmentSchema, form, {
      onProgress,
      ...(signal && { signal }),
    });
    return { ...upload, status: 'uploaded', progress: 1 };
  } catch (error) {
    const code = error instanceof ApiError ? error.problem?.code : undefined;
    const problem = code && PROBLEMS_BY_CODE[code];
    return problem
      ? { ...upload, status: 'rejected', problem }
      : { ...upload, status: 'failed', progress: 0 };
  }
}

/** Files that the user has chosen, from choosing them until they are stored. */
export function useUploads(defaultKind?: AttachmentKind) {
  const queryClient = useQueryClient();
  const [uploads, setUploads] = useState<Upload[]>([]);

  const sending = useRef<AbortController>(null);

  const change = (key: string, changes: Partial<Upload>) =>
    setUploads((all) => all.map((item) => (item.key === key ? { ...item, ...changes } : item)));

  return {
    uploads,
    hasFilesToSend: uploads.some(canBeSent),

    async add(files: readonly File[]): Promise<void> {
      const added = await Promise.all(
        files.map(async (file): Promise<Upload> => {
          const problem = await problemOf(file);
          const isImage = file.type.startsWith('image/');
          return {
            key: crypto.randomUUID(),
            file,
            // No guessing whether a picture is an X-ray or a receipt.
            kind: defaultKind ?? (isImage ? 'photo' : 'other'),
            progress: 0,
            ...(problem ? { status: 'rejected', problem } : { status: 'ready' }),
          };
        }),
      );
      setUploads((all) => [...all, ...added]);
    },

    remove: (key: string) => setUploads((all) => all.filter((item) => item.key !== key)),
    setKind: (key: string, kind: AttachmentKind) => change(key, { kind }),

    /** Stops sending. Files that are already stored stay. */
    cancel: () => sending.current?.abort(),

    /** Sends the files one by one and returns the ones that were not stored. */
    async sendAll(link: UploadLink): Promise<Upload[]> {
      const { signal } = (sending.current = new AbortController());
      const notStored: Upload[] = [];
      const waiting = uploads.filter(canBeSent);
      for (const upload of waiting) {
        if (signal.aborted) break;
        change(upload.key, { status: 'uploading', progress: 0 });
        const result = await send(upload, link, {
          onProgress: (progress) => change(upload.key, { progress }),
          signal,
        });
        change(upload.key, result);
        if (result.status !== 'uploaded') notStored.push(result);
      }
      if (waiting.length > 0) void queryClient.invalidateQueries();
      return notStored;
    },
  };
}

export type Uploads = ReturnType<typeof useUploads>;

/**
 * Reports files that were not stored although their visit or expense was saved. The message stays
 * after the form has closed and can try again.
 */
export function useReportNotStored() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  return function report(uploads: readonly Upload[], link: UploadLink): void {
    if (uploads.length === 0) return;

    const retryable = uploads.filter(canBeSent);
    async function tryAgain(): Promise<void> {
      const results: Upload[] = [];
      for (const upload of retryable) results.push(await send(upload, link));
      const notStored = results.filter(({ status }) => status !== 'uploaded');
      if (notStored.length < results.length) {
        toast.success(t('files.added', { count: results.length - notStored.length }));
        void queryClient.invalidateQueries();
      }
      report(notStored, link);
    }

    toast.error(t('files.notUploaded', { count: uploads.length }), {
      description: uploads
        .map(({ file, problem }) =>
          problem ? `${file.name}: ${t(`files.problems.${problem}`)}` : file.name,
        )
        .join('\n'),
      descriptionClassName: 'whitespace-pre-line wrap-anywhere',
      duration: Infinity,
      closeButton: true,
      ...(retryable.length > 0 && {
        action: { label: t('actions.tryAgain'), onClick: () => void tryAgain() },
      }),
    });
  };
}
