import { type Problem, problemSchema } from '@toothwallet/shared';
import type { ZodType } from 'zod';

const BASE_URL = '/api/v1';

export type QueryParameters = Record<string, string | number | boolean | undefined>;

/** A failed request. Without `problem`, the API could not be reached or gave no usable answer. */
export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(
    readonly status: number,
    readonly problem?: Problem,
  ) {
    super(problem?.detail ?? 'The API could not be reached');
  }

  get isNotFound(): boolean {
    return this.problem?.code === 'NOT_FOUND';
  }
}

function urlOf(path: string, query: QueryParameters = {}): string {
  const parameters = new URLSearchParams(
    Object.entries(query)
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([name, value]) => [name, String(value)]),
  );
  return `${BASE_URL}${path}${parameters.size > 0 ? `?${parameters}` : ''}`;
}

const toError = (status: number, content: unknown) =>
  new ApiError(status, problemSchema.safeParse(content).data);

async function send(
  method: string,
  path: string,
  { query, body, signal }: { query?: QueryParameters; body?: unknown; signal?: AbortSignal },
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(urlOf(path, query), {
      method,
      ...(signal && { signal }),
      ...(body !== undefined && {
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' },
      }),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0);
  }

  if (!response.ok) {
    throw toError(response.status, await response.json().catch(() => undefined));
  }
  return response;
}

async function request(...parameters: Parameters<typeof send>): Promise<unknown> {
  const response = await send(...parameters);
  return response.status === 204 ? undefined : response.json().catch(() => undefined);
}

export interface UploadOptions {
  /** Called with a value from 0 to 1. */
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
}

/** Uses XMLHttpRequest, because fetch cannot report upload progress. */
function sendForm(
  path: string,
  form: FormData,
  { onProgress, signal }: UploadOptions,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const upload = new XMLHttpRequest();
    upload.open('POST', urlOf(path));
    upload.responseType = 'json';
    upload.upload.addEventListener('progress', ({ loaded, total }) => {
      if (total > 0) onProgress?.(loaded / total);
    });
    upload.addEventListener('load', () => {
      const { status, response } = upload as { status: number; response: unknown };
      if (status >= 200 && status < 300) resolve(response);
      else reject(toError(status, response));
    });
    upload.addEventListener('error', () => reject(new ApiError(0)));
    upload.addEventListener('abort', () => reject(new ApiError(0)));
    signal?.addEventListener('abort', () => upload.abort());
    upload.send(form);
  });
}

/** Every JSON response is checked against the schema that the API uses too. */
export const api = {
  get: async <T>(
    path: string,
    schema: ZodType<T>,
    query?: QueryParameters,
    signal?: AbortSignal,
  ): Promise<T> =>
    schema.parse(
      await request('GET', path, { ...(query && { query }), ...(signal && { signal }) }),
    ),
  post: async <T>(path: string, schema: ZodType<T>, body: unknown): Promise<T> =>
    schema.parse(await request('POST', path, { body })),
  patch: async <T>(path: string, schema: ZodType<T>, body: unknown): Promise<T> =>
    schema.parse(await request('PATCH', path, { body })),
  upload: async <T>(
    path: string,
    schema: ZodType<T>,
    form: FormData,
    options: UploadOptions = {},
  ): Promise<T> => schema.parse(await sendForm(path, form, options)),
  download: async (path: string, query: QueryParameters): Promise<Blob> =>
    (await send('GET', path, { query })).blob(),
  /** For links and images that the browser loads by itself. */
  url: urlOf,
  delete: async (path: string): Promise<void> => {
    await request('DELETE', path, {});
  },
};
