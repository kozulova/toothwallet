import { type Problem, problemSchema } from '@toothwallet/shared';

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

  get isUnauthenticated(): boolean {
    return this.problem?.code === 'UNAUTHENTICATED';
  }

  get isNotFound(): boolean {
    return this.problem?.code === 'NOT_FOUND';
  }
}

export function urlOf(path: string, query: QueryParameters = {}): string {
  const parameters = new URLSearchParams(
    Object.entries(query)
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([name, value]) => [name, String(value)]),
  );
  return `${BASE_URL}${path}${parameters.size > 0 ? `?${parameters}` : ''}`;
}

const toError = (status: number, content: unknown) =>
  new ApiError(status, problemSchema.safeParse(content).data);

interface RequestOptions {
  query?: QueryParameters;
  body?: unknown;
  signal?: AbortSignal;
  /** Sent as "Authorization: Bearer". */
  accessToken?: string | undefined;
  /** The browser finishes the request even if the page is closed or reloaded. */
  keepalive?: boolean;
}

export async function send(
  method: string,
  path: string,
  { query, body, signal, accessToken, keepalive = false }: RequestOptions = {},
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(urlOf(path, query), {
      method,
      keepalive,
      ...(signal && { signal }),
      headers: {
        ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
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

export interface UploadOptions {
  /** Called with a value from 0 to 1. */
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
}

/** Uses XMLHttpRequest, because fetch cannot report upload progress. */
export function sendForm(
  path: string,
  form: FormData,
  { onProgress, signal, accessToken }: UploadOptions & Pick<RequestOptions, 'accessToken'>,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const upload = new XMLHttpRequest();
    upload.open('POST', urlOf(path));
    upload.responseType = 'json';
    if (accessToken) upload.setRequestHeader('Authorization', `Bearer ${accessToken}`);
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
