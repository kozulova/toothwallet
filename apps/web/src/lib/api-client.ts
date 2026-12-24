import type { ZodType } from 'zod';

import { ApiError, type QueryParameters, send, sendForm, type UploadOptions } from './http';
import { accessToken, forgetSession, refreshSession } from './session';

export { ApiError, type QueryParameters, type UploadOptions } from './http';

/**
 * Runs a request with the access token. If the token has expired, gets a new one and tries once
 * more. Requests that fail at the same time share one refresh.
 */
async function authorized<T>(run: (token: string | undefined) => Promise<T>): Promise<T> {
  const token = accessToken();
  try {
    return await run(token);
  } catch (error) {
    if (!isUnauthenticated(error)) throw error;
  }

  // Another request may have refreshed it in the meantime.
  if (accessToken() === token) await refreshSession();
  try {
    return await run(accessToken());
  } catch (error) {
    // Not even a new token is accepted, so signing in again is the only way out.
    if (isUnauthenticated(error)) forgetSession();
    throw error;
  }
}

const isUnauthenticated = (error: unknown): boolean =>
  error instanceof ApiError && error.isUnauthenticated;

type RequestOptions = Omit<NonNullable<Parameters<typeof send>[2]>, 'accessToken'>;

const sendAuthorized = (method: string, path: string, options: RequestOptions) =>
  authorized((token) => send(method, path, { ...options, accessToken: token }));

async function request(method: string, path: string, options: RequestOptions): Promise<unknown> {
  const response = await sendAuthorized(method, path, options);
  return response.status === 204 ? undefined : response.json().catch(() => undefined);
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
  ): Promise<T> =>
    schema.parse(
      await authorized((token) => sendForm(path, form, { ...options, accessToken: token })),
    ),
  /** Files too, because a link or image of the browser cannot send the access token. */
  download: async (
    path: string,
    query: QueryParameters = {},
    signal?: AbortSignal,
  ): Promise<Blob> =>
    (await sendAuthorized('GET', path, { query, ...(signal && { signal }) })).blob(),
  delete: async (path: string): Promise<void> => {
    await request('DELETE', path, {});
  },
};
