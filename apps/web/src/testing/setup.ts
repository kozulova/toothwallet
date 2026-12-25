import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

import { resetSession } from '@/lib/session';

// A page can take longer than the usual second to appear while all test files run at once.
configure({ asyncUtilTimeout: 5_000 });

// Browser features that jsdom does not have and the components need.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
window.ResizeObserver = ResizeObserverStub;

// Everything counts as visible.
class IntersectionObserverStub {
  constructor(private readonly callback: (entries: { isIntersecting: boolean }[]) => void) {}
  observe(): void {
    this.callback([{ isIntersecting: true }]);
  }
  disconnect(): void {}
}
window.IntersectionObserver = IntersectionObserverStub as never;
URL.createObjectURL = () => `blob:${window.location.origin}/${crypto.randomUUID()}`;
URL.revokeObjectURL = () => undefined;
window.matchMedia = (query) =>
  Object.assign(new EventTarget(), { matches: false, media: query }) as MediaQueryList;
window.scrollTo = () => undefined;
Element.prototype.scrollIntoView = () => undefined;
Element.prototype.hasPointerCapture = () => false;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  resetSession();
});
