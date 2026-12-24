import { act, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { api } from '@/lib/api-client';
import { refreshSession } from '@/lib/session';
import { updateSettings } from '@/lib/settings';
import { authSession, owner, page, visit } from '@/testing/mock-data';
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

/** The landing page has three: in the navigation, at the top and at the end. */
const googleButtons = () => screen.findAllByRole('button', { name: 'Continue with Google' });
const googleButton = async () => (await googleButtons())[0] as HTMLElement;
const refreshes = (all: { path: string }[]) =>
  all.filter(({ path }) => path === '/auth/refresh').length;

// Loaded on demand. The first time can take longer than a test waits for a button.
beforeAll(async () => {
  await import('@/pages/landing-page');
});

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

describe('the landing page', () => {
  it('has three buttons that start the same sign-in, and sends one request at a time', async () => {
    const answer = Promise.withResolvers<Response>();
    const { all, user } = renderApp('/', SIGNED_OUT);
    const buttons = await googleButtons();
    expect(buttons).toHaveLength(3);

    const { fetch } = globalThis;
    vi.stubGlobal('fetch', (input: string, init?: RequestInit) =>
      Promise.all([fetch(input, init).catch(() => undefined), answer.promise]).then(
        ([, response]) => response,
      ),
    );
    for (const button of buttons) await user.click(button);
    expect(all.filter(({ path }) => path === '/auth/google')).toHaveLength(1);
    expect(screen.getAllByText('Signing in…').length).toBeGreaterThan(1);

    answer.resolve(Response.json(authSession));
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeTruthy();
  });

  it('still returns to the page that was asked for after reading a section', async () => {
    const { user } = renderApp('/history', { ...SIGNED_OUT, 'POST /auth/google': authSession });
    await user.click(await screen.findByRole('link', { name: 'Explore features' }));
    expect(window.location.hash).toBe('#features');
    await user.click(await googleButton());
    expect(await screen.findByRole('heading', { name: 'Dental History' })).toBeTruthy();
  });

  it('lets visitors look at one person of the example family', async () => {
    const { user } = renderApp('/', SIGNED_OUT);
    const demo = within(await screen.findByRole('region', { name: /example family/ }));
    expect(demo.getByRole('status').textContent).toBe('Family dental expenses$1,240');
    for (const [name, total] of [
      ['Alex', '$520'],
      ['Sarah', '$380'],
      ['Emma', '$210'],
      ['Noah', '$130'],
    ] as const) {
      await user.click(demo.getByRole('button', { name: `${name} ${total}` }));
      expect(demo.getByRole('status').textContent).toBe(`${name}’s dental expenses${total}`);
    }
    expect(demo.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      'NCheck-upNoah, 8 Oct$60',
      'NCleaningNoah, 15 Apr$70',
    ]);
  });

  it('opens and closes the menu', async () => {
    const { user } = renderApp('/', SIGNED_OUT);
    await user.click(await screen.findByRole('button', { name: 'Open menu' }));
    expect(screen.getByRole('navigation', { name: 'Menu' })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('navigation', { name: 'Menu' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open menu' }));
  });

  it('is always light, and gives the chosen theme back afterwards', async () => {
    updateSettings({ theme: 'dark' });
    const { user } = renderApp('/', { ...SIGNED_OUT, 'POST /auth/google': authSession });
    const button = await googleButton();
    expect(document.documentElement.dataset.theme).toBe('light');
    await user.click(button);
    await screen.findByRole('heading', { name: 'Overview' });
    expect(document.documentElement.dataset.theme).toBe('dark');
    updateSettings({ theme: 'device' });
  });

  it.each([
    ['/privacy', 'Privacy Policy'],
    ['/terms', 'Terms of Service'],
    ['/contact', 'Contact'],
  ])('%s can be read without signing in', async (path, title) => {
    renderApp(path, SIGNED_OUT);
    expect(await screen.findByRole('heading', { name: title })).toBeTruthy();
    expect(window.location.pathname).toBe(path);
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
    expect(window.location.pathname).toBe('/');
    expect(all.map(({ path }) => path)).toEqual(['/auth/refresh']);
  });

  it('leads from the old login address to the start', async () => {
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
  const inSettings = () => within(screen.getByRole('main'));

  it('is also in the sidebar, below the name and the role', async () => {
    const { all, user } = renderApp('/', { 'POST /auth/logout': new Response(null) });
    const sidebar = within(await screen.findByRole('complementary'));
    const profile = await sidebar.findByRole('link', { name: 'Ann Example Account owner' });
    expect(profile.getAttribute('href')).toBe(`/family/${owner.id}`);

    await user.click(sidebar.getByRole('button', { name: 'Sign out' }));
    expect(await googleButton()).toBeTruthy();
    expect(all.filter(({ path }) => path === '/auth/logout')).toHaveLength(1);
  });

  it('ends the session on the server, forgets the records and shows the landing page', async () => {
    const { all, user } = renderApp('/settings', {
      'POST /auth/logout': new Response(null),
      'POST /auth/google': newSession,
    });
    expect(await screen.findByText('ann@example.com')).toBeTruthy();
    await user.click(inSettings().getByRole('button', { name: 'Sign out' }));

    await user.click(await googleButton());
    expect(all.filter(({ path }) => path === '/auth/logout')).toHaveLength(1);
    // Starts at the beginning, because the next person may be someone else.
    await waitFor(() => expect(window.location.pathname).toBe('/'));
  });

  it('says so when the server cannot be reached, because the cookie is still there', async () => {
    const { user } = renderApp('/settings', {
      'POST /auth/logout': new Response('', { status: 502 }),
    });
    await screen.findByText('ann@example.com');
    await user.click(inSettings().getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText(/You are still signed in/)).toBeTruthy();
    expect(inSettings().getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });
});
