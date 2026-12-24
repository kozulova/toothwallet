import { type AuthSessionDto, authSessionSchema, type UserDto } from '@toothwallet/shared';
import { useSyncExternalStore } from 'react';

import { ApiError, send } from './http';

/**
 * Who is signed in. The access token lives only in this variable: not in localStorage, where other
 * scripts could read it later. After a reload, the refresh cookie brings the session back. Scripts
 * cannot read that cookie, and this file never sees it.
 */
export type Session =
  /** The app has just started and asks the server. */
  | { status: 'restoring' }
  /** The server did not answer, so nobody knows. The cookie may still be good. */
  | { status: 'unavailable' }
  | { status: 'signedOut'; byUser: boolean }
  | { status: 'signedIn'; user: UserDto; accessToken: string };

let current: Session = { status: 'restoring' };
let refreshing: Promise<void> | undefined;
const listeners = new Set<() => void>();

function change(next: Session): void {
  current = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useAuth = (): Session => useSyncExternalStore(subscribe, () => current);

export const accessToken = (): string | undefined =>
  current.status === 'signedIn' ? current.accessToken : undefined;

/** The session is over on the server, or nobody can tell any more who this is. */
export function forgetSession({ byUser = false } = {}): void {
  change({ status: 'signedOut', byUser });
}

/** For tests, where all of them share this module. */
export function resetSession(): void {
  refreshing = undefined;
  change({ status: 'restoring' });
}

/**
 * `keepalive`, because the server replaces the cookie with every refresh. If a reload cancelled the
 * answer, the browser would keep the old cookie, and the server would take it for a stolen one.
 */
async function requestSession(path: string, body?: unknown): Promise<AuthSessionDto> {
  const response = await send('POST', `/auth/${path}`, { body, keepalive: true });
  return authSessionSchema.parse(await response.json());
}

const CONFLICT_DELAY_MS = 300;

/** Another tab may have refreshed a moment ago. Its new cookie then works here too. */
async function requestRefresh(): Promise<AuthSessionDto> {
  try {
    return await requestSession('refresh');
  } catch (error) {
    if (!(error instanceof ApiError && error.problem?.code === 'REFRESH_CONFLICT')) throw error;
    await new Promise((resolve) => setTimeout(resolve, CONFLICT_DELAY_MS));
    return requestSession('refresh');
  }
}

/**
 * Gets a new access token. All callers share one request, because a refresh token works only once.
 * Only a clear "no" from the server signs out. If it cannot be reached, the session is kept.
 */
export function refreshSession(): Promise<void> {
  refreshing ??= requestRefresh()
    .then((session) => change({ status: 'signedIn', ...session }))
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.isUnauthenticated) forgetSession();
      throw error;
    })
    .finally(() => {
      refreshing = undefined;
    });
  return refreshing;
}

/** Asks once when the app starts, and again while the server does not answer. */
export async function restoreSession(): Promise<void> {
  await refreshSession().catch(() => {
    if (current.status === 'restoring') change({ status: 'unavailable' });
  });
}

export async function signIn(idToken: string): Promise<void> {
  change({ status: 'signedIn', ...(await requestSession('google', { idToken })) });
}

/** Rejects if the server cannot be reached: the cookie would still be there after a reload. */
export async function signOut(): Promise<void> {
  // A refresh that is still running would sign in again.
  await refreshing?.catch(() => undefined);
  await send('POST', '/auth/logout');
  forgetSession({ byUser: true });
}
