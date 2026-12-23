import '@/i18n';

import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { App } from '@/app/app';

import { clinic, emptyDashboard, page } from './mock-data';

type Answer = unknown;
export interface SentRequest {
  method: string;
  path: string;
  body: unknown;
}

const DEFAULTS: Record<string, Answer> = {
  'GET /health': { status: 'ok', version: '0.1.0', database: 'up' },
  'GET /dashboard': emptyDashboard,
  'GET /clinics': page([clinic]),
  'GET /visits': page([]),
  'GET /dentists': { items: [] },
  'GET /teeth': { items: [] },
  'GET /expenses': page([]),
  'GET /attachments': page([]),
  'GET /expenses/summary': {
    totalsByCurrency: [],
    byCategory: [],
    byMonth: { months: [], series: [] },
  },
};

/**
 * Renders the whole app at an address, with a fake API. Answers are keyed like "GET /visits".
 * A Response is returned as it is; anything else becomes JSON. Returns what the app sent.
 */
export function renderApp(address: string, answers: Record<string, Answer> = {}) {
  const sent: SentRequest[] = [];
  const all = { ...DEFAULTS, ...answers };

  vi.stubGlobal('fetch', (input: string, init: RequestInit = {}) => {
    const path = input.replace('/api/v1', '').split('?')[0] ?? '';
    const method = init.method ?? 'GET';
    if (method !== 'GET') {
      sent.push({
        method,
        path,
        body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      });
    }
    const answer = all[`${method} ${path}`];
    if (answer === undefined) return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve(answer instanceof Response ? answer.clone() : Response.json(answer));
  });

  // Uploads use XMLHttpRequest, because fetch reports no progress.
  class FakeUpload extends EventTarget {
    readonly upload = new EventTarget();
    status = 0;
    response: unknown;
    private path = '';

    open(_: string, url: string): void {
      this.path = url.replace('/api/v1', '');
    }
    send(form: FormData): void {
      sent.push({ method: 'POST', path: this.path, body: Object.fromEntries(form) });
      void this.answer(all[`POST ${this.path}`]);
    }
    private async answer(answer: Answer): Promise<void> {
      if (answer === undefined) {
        this.dispatchEvent(new Event('error'));
        return;
      }
      const response = answer instanceof Response ? answer.clone() : Response.json(answer);
      this.status = response.status;
      this.response = await response.json();
      this.dispatchEvent(new Event('load'));
    }
  }
  vi.stubGlobal('XMLHttpRequest', FakeUpload);

  window.history.pushState(null, '', address);
  render(<App />);
  return { sent, user: userEvent.setup() };
}
