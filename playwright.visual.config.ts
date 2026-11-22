import { defineConfig } from '@playwright/test';

// Visual regression: engine (T-029, tests/visual/engine.spec.ts) dan galeri komponen UI (T-055, tests/visual/ui.spec.ts).
// Baseline: tests/visual/*-snapshots/. Perbarui hanya untuk perubahan visual yang disengaja: `pnpm test:visual --update-snapshots`.
export default defineConfig({
  testDir: 'tests/visual',
  timeout: 30_000,
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: 'disabled' } },
  use: { viewport: { width: 800, height: 800 }, deviceScaleFactor: 1, colorScheme: 'light' },
  projects: [
    { name: 'engine', testMatch: /engine\.spec\.ts/, use: { browserName: 'chromium', baseURL: 'http://127.0.0.1:5179' } },
    { name: 'ui', testMatch: /ui\.spec\.ts/, use: { browserName: 'chromium', baseURL: 'http://127.0.0.1:5180', viewport: { width: 900, height: 900 } } },
  ],
  webServer: [
    { command: 'pnpm --filter @gerak/engine visual:serve', url: 'http://127.0.0.1:5179', reuseExistingServer: true, timeout: 60_000 },
    { command: 'pnpm --filter @gerak/ui gallery:serve', url: 'http://127.0.0.1:5180', reuseExistingServer: true, timeout: 60_000 },
  ],
});
