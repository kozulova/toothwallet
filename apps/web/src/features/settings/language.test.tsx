import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  formatAxisAmount,
  formatDate,
  formatFileSize,
  formatMoney,
  formatMonth,
  toothName,
} from '@/lib/format';
import { updateSettings } from '@/lib/settings';
import { renderApp } from '@/testing/render-app';

// Intl separates groups with spaces that do not break.
const spaces = (text: string) => text.replace(/\s/g, ' ');

afterEach(() => {
  act(() => updateSettings({ language: 'en' }));
});

describe('the language', () => {
  it('changes in the settings at once, and is remembered', async () => {
    const { user } = renderApp('/settings');
    await user.click(await screen.findByRole('radio', { name: 'Українська' }));

    expect(await screen.findByRole('heading', { name: 'Параметри' })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Стоматологічна історія' })[0]).toBeTruthy();
    expect(document.documentElement.lang).toBe('uk');
    expect(localStorage.getItem('toothwallet.settings')).toContain('"language":"uk"');

    await user.click(screen.getByRole('radio', { name: 'English' }));
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy();
    expect(document.documentElement.lang).toBe('en');
  });

  it('can be changed before signing in, with hryvnias in the example', async () => {
    const { user } = renderApp('/', {
      'POST /auth/refresh': Response.json(
        {
          type: 'about:blank',
          title: 'Not signed in',
          status: 401,
          code: 'UNAUTHENTICATED',
          detail: 'Sign in to continue.',
          requestId: 'r',
        },
        { status: 401 },
      ),
    });
    const banner = within(await screen.findByRole('banner'));
    const [button] = banner.getAllByRole('button', { name: 'Українська' });
    await user.click(button as HTMLElement);

    const demo = within(await screen.findByRole('region', { name: /прикладі родини/ }));
    expect(spaces(demo.getByRole('status').textContent)).toBe(
      'Витрати родини на стоматологію24 800 ₴',
    );
    await user.click(demo.getByRole('button', { name: /Матвій/ }));
    expect(spaces(demo.getByRole('status').textContent)).toBe(
      'Матвій: витрати на стоматологію2 600 ₴',
    );
    expect(document.title).toContain('витрати родини');
  });

  it('is asked for in the PDF', async () => {
    act(() => updateSettings({ language: 'uk' }));
    const { user } = renderApp('/settings/export', {
      'GET /exports/dental-history': {
        product: 'Toothwallet',
        member: { firstName: 'Ann', lastName: null },
        exportedAt: '2026-12-25T12:00:00.000Z',
        period: { from: null, to: null },
        visits: [],
        teeth: [],
        otherExpenses: [
          {
            paymentDate: '2026-05-01',
            amount: '800.00',
            currency: 'UAH',
            category: 'cleaning',
            description: null,
            clinic: null,
            files: [],
          },
        ],
        totalsByCurrency: [{ currency: 'UAH', total: '800.00', count: 1 }],
      },
    });
    const addresses: string[] = [];
    const { fetch } = globalThis;
    vi.stubGlobal('fetch', (address: string, init?: RequestInit) => {
      addresses.push(address);
      return fetch(address, init);
    });

    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('button', { name: 'Закрити' })).toBeTruthy();
    await user.click(await dialog.findByRole('button', { name: 'Створити PDF' }));
    await waitFor(() =>
      expect(addresses).toContainEqual(expect.stringMatching(/format=pdf.*language=uk/)),
    );
  });

  it.each([
    [['uk-UA', 'en'], 'uk', 'UAH'],
    [['pl-PL', 'uk', 'en'], 'uk', 'UAH'],
    [['de-DE'], 'en', 'USD'],
  ])('starts as the browser asks: %s', async (languages, language, currency) => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages);
    vi.resetModules();
    const settings = await import('@/lib/settings');
    expect(settings.currentLanguage()).toBe(language);
    settings.updateSettings({ theme: 'light' });
    expect(JSON.parse(localStorage.getItem('toothwallet.settings') ?? '')).toMatchObject({
      language,
      currency,
    });
    vi.restoreAllMocks();
  });
});

describe('Ukrainian formats', () => {
  it('covers amounts, dates, sizes and teeth', () => {
    act(() => updateSettings({ language: 'uk' }));
    expect(spaces(formatMoney('24800.50', 'UAH'))).toBe('24 800,50 ₴ UAH');
    expect(spaces(formatMoney('12345678901234.50', 'EUR', { withCode: false }))).toBe(
      '12 345 678 901 234,50 €',
    );
    expect(spaces(formatAxisAmount(1500, 'UAH'))).toBe('1,5 тис. ₴');
    expect(formatDate('2026-11-05', 'text')).toBe('5 лист. 2026');
    expect(spaces(formatMonth('2026-12'))).toBe('Грудень 2026 р.');
    expect(formatFileSize(2_500_000)).toBe('3 МБ');
    expect(toothName(23)).toBe('верхнє ліве ікло');
  });
});
