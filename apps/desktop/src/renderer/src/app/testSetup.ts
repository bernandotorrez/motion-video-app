import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, expect } from 'vitest';
import * as axeMatchers from 'vitest-axe/matchers';

expect.extend(axeMatchers);

// Vitest desktop tanpa berkas konfigurasi: tes DOM memuat berkas ini untuk matcher jest-dom dan pembersihan.
afterEach(() => cleanup());

// jsdom tidak punya ResizeObserver dan matchMedia; komponen yang mengukur area/ mengikuti preferensi OS memakainya.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
const g = globalThis as { ResizeObserver?: unknown; matchMedia?: unknown };
g.ResizeObserver ??= ResizeObserverStub;
g.matchMedia ??= (query: string) => ({
  matches: false,
  media: query,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  addListener: () => undefined,
  removeListener: () => undefined,
  onchange: null,
  dispatchEvent: () => false,
});
