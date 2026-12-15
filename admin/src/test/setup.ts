import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => cleanup());

// jsdom no trae estas APIs que usan Radix y el sidebar de shadcn.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false, media: query, onchange: null,
    addEventListener: () => undefined, removeEventListener: () => undefined,
    addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false,
  }),
});
class RO { observe() {} unobserve() {} disconnect() {} }
globalThis.ResizeObserver ??= RO as never;
for (const name of ['scrollIntoView', 'hasPointerCapture', 'releasePointerCapture']) {
  if (!(name in Element.prototype)) Object.defineProperty(Element.prototype, name, { value: () => false, configurable: true });
}

import { server } from './server';
import { useAuth } from '@/stores/auth';
import { queryClient } from '@/lib/query';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  server.resetHandlers();
  useAuth.setState({ status: 'checking', accessToken: null, refreshToken: null, admin: null });
  sessionStorage.clear();
  queryClient.clear();
});
afterAll(() => server.close());
