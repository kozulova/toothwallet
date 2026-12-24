import '@/i18n';

import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { App } from '@/app/app';

import { alone, authSession, clinic, emptyDashboard, page } from './mock-data';

type Answer = unknown;
/** Answers in this order, and then always like the last one. */
export const inOrder = (...answers: Answer[]) => new Answers(answers);
class Answers {
  constructor(private readonly left: Answer[]) {}
  next(): Answer {
    return this.left.length > 1 ? this.left.shift() : this.left[0];
  }
}

export interface SentRequest {
  method: string;
  path: string;
  body: unknown;
  /** The access token that was sent. */
  token?: string | undefined;
  /** Finished even if the page is reloaded. */
  keepalive?: boolean | undefined;
}

const DEFAULTS: Record<string, Answer> = {
  // Someone is signed in, unless a test says otherwise.
  'POST /auth/refresh': authSession,
  'GET /health': { status: 'ok', version: '0.1.0', database: 'up' },
  'GET /dashboard': emptyDashboard,
  'GET /clinics': page([clinic]),
  'GET /visits': page([]),
  'GET /families/me': alone,
  'GET /families/me/members': { items: [] },
  'GET /dentists': { items: [] },
  'GET /teeth': { items: [] },
  'GET /expenses': page([]),
  'GET /attachments': page([]),
  'GET /expenses/summary': {
    totalsByCurrency: [],
    byCategory: [],
    byMember: [],
    byMonth: { months: [], series: [] },
  },
};

/**
 * Renders the whole app at an address, with a fake API. Answers are keyed like "GET /visits".
 * A Response is returned as it is; anything else becomes JSON. Returns what the app
 * sent, except for signing in and out: `all` has every request.
 */
export function renderApp(address: string, answers: Record<string, Answer> = {}) {
  const sent: SentRequest[] = [];
  const all: SentRequest[] = [];
  const byRequest = { ...DEFAULTS, ...answers };
  const answerTo = (request: string): Answer => {
    const answer = byRequest[request];
    return answer instanceof Answers ? answer.next() : answer;
  };

  vi.stubGlobal('fetch', (input: string, init: RequestInit = {}) => {
    const path = input.replace('/api/v1', '').split('?')[0] ?? '';
    const method = init.method ?? 'GET';
    const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    const { Authorization } = (init.headers ?? {}) as Record<string, string | undefined>;
    all.push({
      method,
      path,
      body,
      token: Authorization?.replace('Bearer ', ''),
      keepalive: init.keepalive,
    });
    if (method !== 'GET' && !path.startsWith('/auth/')) sent.push({ method, path, body });
    const answer = answerTo(`${method} ${path}`);
    if (answer === undefined) return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve(answer instanceof Response ? answer.clone() : Response.json(answer));
  });

  // Uploads use XMLHttpRequest, because fetch reports no progress.
  class FakeUpload extends EventTarget {
    readonly upload = new EventTarget();
    status = 0;
    response: unknown;
    private path = '';
    private token?: string;

    open(_: string, url: string): void {
      this.path = url.replace('/api/v1', '');
    }
    setRequestHeader(_: string, value: string): void {
      this.token = value.replace('Bearer ', '');
    }
    send(form: FormData): void {
      const request = { method: 'POST', path: this.path, body: Object.fromEntries(form) };
      sent.push(request);
      all.push({ ...request, token: this.token });
      void this.answer(answerTo(`POST ${this.path}`));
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
  return { sent, all, user: userEvent.setup() };
}
