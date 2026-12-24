import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { api } from '@/lib/api-client';
import { refreshSession } from '@/lib/session';
import { authSession, page, visit } from '@/testing/mock-data';
import { inOrder, renderApp } from '@/testing/render-app';

/** Stands in for Google's button, which only Google's own script can draw. */
const google = vi.hoisted((): { credential?: string } => ({ credential: 'google-credential' }));
vi.mock('@react-oauth/google', () => ({
  GoogleOAuthProvider: ({ children }: { children: React.ReactNode }) => children,
  GoogleLogin: ({ onSuccess }: { onSuccess: (response: { credential?: string }) => void }) => (
    <button
      type="button"
      onClick={() => onSuccess(google.credential ? { credential: google.credential } : {})}
    >
      Continue with Google
    </button>
  ),
}));

const problem = (status: number, code: string): Response =>
  Response.json(
    { type: 'about:blank', title: code, status, code, detail: 'Internal detail', requestId: 'r1' },
    { status },
  );
const refused = () => problem(401, 'UNAUTHENTICATED');
const newSession = { ...authSession, accessToken: 'token-2' };
const SIGNED_OUT = { 'POST /auth/refresh': refused() };

const googleButton = () => screen.findByRole('button', { name: 'Continue with Google' });
const refreshes = (all: { path: string }[]) =>
  all.filter(({ path }) => path === '/auth/refresh').length;

describe('signing in', () => {
  it('sends the Google credential, returns to the page that was asked for, and stores nothing', async () => {
    const { all, user } = renderApp('/history?sort=oldest', {
      ...SIGNED_OUT,
      'POST /auth/google': authSession,
      'GET /visits': page([visit]),
    });

    await user.click(await googleButton());
    expect(await screen.findByRole('heading', { name: 'Dental History' })).toBeTruthy();
    expect(window.location.search).toBe('?sort=oldest');
    expect(all).toContainEqual({
      method: 'POST',
      path: '/auth/google',
      body: { idToken: 'google-credential' },
      token: undefined,
      keepalive: true,
    });
    await waitFor(() =>
      expect(all).toContainEqual(expect.objectContaining({ path: '/visits', token: 'token-1' })),
    );
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/token|credential/);
  });

  it.each([
    [refused(), 'Signing in did not work. Try again.'],
    [problem(429, 'TOO_MANY_REQUESTS'), 'Too many attempts. Wait a minute and try again.'],
    [problem(409, 'ACCOUNT_CONFLICT'), "This Google account can't be used here."],
    [new Response('Bad gateway', { status: 502 }), "Toothwallet can't reach its server."],
  ])('explains a failure without internal details (%#)', async (answer, message) => {
    const { user } = renderApp('/', { ...SIGNED_OUT, 'POST /auth/google': answer });
    await user.click(await googleButton());

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(message);
    expect(alert.textContent).not.toContain('Internal detail');
    expect(await googleButton()).toBeTruthy();
  });

  it('treats an answer without a credential as a failure', async () => {
    delete google.credential;
    const { all, user } = renderApp('/login', SIGNED_OUT);
    await user.click(await googleButton());
    google.credential = 'google-credential';
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(all.some(({ path }) => path === '/auth/google')).toBe(false);
  });
});

describe('protected pages', () => {
  it('restores the session after a reload', async () => {
    const { all } = renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeTruthy();
    // With keepalive, or a second reload could lose the new cookie and end the session.
    expect(all[0]).toMatchObject({ path: '/auth/refresh', keepalive: true });
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull();
  });

  it('asks for no records while signed out', async () => {
    const { all } = renderApp('/settings', SIGNED_OUT);
    await googleButton();
    expect(window.location.pathname).toBe('/login');
    expect(all.map(({ path }) => path)).toEqual(['/auth/refresh']);
  });

  it('leaves the login page when already signed in', async () => {
    renderApp('/login');
    await waitFor(() => expect(window.location.pathname).toBe('/'));
  });

  it('does not sign out while the server cannot be reached, and continues by itself', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const down = new Response('Bad gateway', { status: 502 });
      renderApp('/', { 'POST /auth/refresh': inOrder(down, authSession) });
      const message = "Toothwallet can't reach its server";
      expect(await screen.findByRole('heading', { name: message })).toBeTruthy();
      await act(() => vi.advanceTimersByTimeAsync(3_000));
      expect(await screen.findByRole('heading', { name: 'Overview' })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('tries once more when another tab has just refreshed', async () => {
    const conflict = problem(409, 'REFRESH_CONFLICT');
    const { all } = renderApp('/', { 'POST /auth/refresh': inOrder(conflict, authSession) });
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeTruthy();
    expect(refreshes(all)).toBe(2);
  });
});

describe('an expired access token', () => {
  it('requests that fail together share one refresh and are repeated once', async () => {
    const { all } = renderApp('/settings', {
      'POST /auth/refresh': inOrder(authSession, newSession),
      'GET /a': inOrder(refused(), new Response('a')),
      'GET /b': inOrder(refused(), new Response('b')),
    });
    await screen.findByRole('heading', { name: 'Settings' });

    const files = await Promise.all([api.download('/a'), api.download('/b')]);
    expect(files.map(({ size }) => size)).toEqual([1, 1]);
    expect(refreshes(all)).toBe(2); // One at the start, one now.
    const tokensOf = (wanted: string) =>
      all.filter(({ path }) => path === wanted).map(({ token }) => token);
    expect(tokensOf('/a')).toEqual(['token-1', 'token-2']);
    expect(tokensOf('/b')).toEqual(['token-1', 'token-2']);
  });

  it('signs out when the session is over', async () => {
    const { all } = renderApp('/settings', {
      'POST /auth/refresh': inOrder(authSession, refused()),
      'GET /a': refused(),
    });
    await screen.findByRole('heading', { name: 'Settings' });
    await expect(api.download('/a')).rejects.toThrow();
    expect(await googleButton()).toBeTruthy();
    expect(all.filter(({ path }) => path === '/a')).toHaveLength(1);
  });

  it('never tries more than twice, even if the new token is refused too', async () => {
    const { all } = renderApp('/settings', {
      'POST /auth/refresh': inOrder(authSession, newSession),
      'GET /a': inOrder(refused(), refused(), new Response('too late')),
    });
    await screen.findByRole('heading', { name: 'Settings' });
    await expect(api.download('/a')).rejects.toThrow();
    expect(all.filter(({ path }) => path === '/a')).toHaveLength(2);
    expect(refreshes(all)).toBe(2);
    expect(await googleButton()).toBeTruthy();
  });

  it('stays signed in when only the refresh could not be reached', async () => {
    renderApp('/settings', {
      'POST /auth/refresh': inOrder(authSession, new Response('', { status: 502 })),
    });
    await screen.findByRole('heading', { name: 'Settings' });
    await act(() => expect(refreshSession()).rejects.toThrow());
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
  });
});

describe('signing out', () => {
  it('ends the session on the server, forgets the records and shows the login page', async () => {
    const { all, user } = renderApp('/settings', {
      'POST /auth/logout': new Response(null),
      'POST /auth/google': newSession,
    });
    expect(await screen.findByText('ann@example.com')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    await user.click(await googleButton());
    expect(all.filter(({ path }) => path === '/auth/logout')).toHaveLength(1);
    // Starts at the beginning, because the next person may be someone else.
    await waitFor(() => expect(window.location.pathname).toBe('/'));
  });

  it('says so when the server cannot be reached, because the cookie is still there', async () => {
    const { user } = renderApp('/settings', {
      'POST /auth/logout': new Response('', { status: 502 }),
    });
    await user.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText(/You are still signed in/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });
});
