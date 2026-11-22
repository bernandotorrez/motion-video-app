import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Galeri komponen UI (packages/ui/gallery) di tiga tema. Dua jaminan yang tidak bisa diberikan jsdom:
 *  1. axe di browser nyata DENGAN `color-contrast` (jsdom tidak punya layout),
 *  2. baseline visual per komponen per tema (diperiksa mata saat membuat/menyetujui baseline).
 */
const THEMES = ['dark', 'light', 'hc'] as const;

declare global {
  interface Window {
    __galleryTitles?: string[];
    __galleryReady?: boolean;
  }
}

async function open(page: Page, theme: string, story?: string) {
  await page.goto(`/?theme=${theme}${story ? `&story=${encodeURIComponent(story)}` : ''}`);
  await page.waitForFunction(() => window.__galleryReady === true);
}

test('galeri memuat komponen batch 1 + 2 (≥ 22 komponen, tiap komponen ≥ 1 story)', async ({ page }) => {
  await open(page, 'dark');
  const titles = await page.evaluate(() => window.__galleryTitles ?? []);
  expect(titles.length).toBeGreaterThanOrEqual(22);
  for (const t of titles) expect(await page.locator(`[data-component="${t}"] [data-story]`).count(), t).toBeGreaterThan(0);
});

for (const theme of THEMES) {
  test(`axe di browser nyata, tema ${theme}: tanpa pelanggaran (termasuk kontras warna)`, async ({ page }) => {
    await open(page, theme);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  });
}

/** Daftar tetap (Playwright butuh nama tes saat definisi); tes pertama menjamin sama dengan isi galeri. */
const COMPONENTS = [
  'Button', 'Card', 'ColorPicker', 'Dialog', 'EmptyState', 'IconButton', 'IllustratedTile', 'Kbd', 'LobbyBackdrop', 'Mascot', 'Menu', 'NumberField', 'Popover', 'ProgressBar', 'PromptBox', 'RadioGroup',
  'Select', 'Slider', 'Splitter', 'Switch', 'Tabs', 'TextField', 'Toast', 'ToggleGroup', 'Tooltip',
];

test('daftar baseline = isi galeri (tidak ada komponen tanpa baseline)', async ({ page }) => {
  await open(page, 'dark');
  const titles = await page.evaluate(() => window.__galleryTitles ?? []);
  expect([...titles].sort()).toEqual([...COMPONENTS].sort());
});

for (const theme of THEMES) {
  for (const component of COMPONENTS) {
    test(`visual: ${component} (${theme})`, async ({ page }) => {
      await open(page, theme, component);
      await expect(page.locator(`[data-component="${component}"]`)).toHaveScreenshot(`${component}-${theme}.png`);
    });
  }
}

/**
 * Keadaan TERBUKA lapisan mengambang (dialog, popover, menu, daftar Select): dibuka lewat keyboard di browser nyata, lalu
 * axe (termasuk kontras) dan baseline per tema. Lapisan tertutup tidak punya isi yang bisa diperiksa.
 */
const OVERLAYS = [
  { title: 'Dialog', open: 'Buka pengaturan', role: 'dialog' },
  { title: 'Dialog', open: 'Hapus proyek', role: 'alertdialog', suffix: 'konfirmasi' },
  { title: 'Popover', open: 'Opsi tampilan', role: 'dialog' },
  { title: 'Menu', open: 'Aksi proyek', role: 'menu' },
  { title: 'Select', open: 'Model AI', role: 'listbox' },
] as const;

for (const theme of THEMES) {
  for (const o of OVERLAYS) {
    const name = `${o.title}${'suffix' in o ? `-${o.suffix}` : ''}`;
    test(`terbuka: ${name} (${theme}) — axe tanpa pelanggaran + baseline`, async ({ page }) => {
      await open(page, theme, o.title);
      await page.getByRole('button', { name: new RegExp(o.open) }).first().focus();
      await page.keyboard.press('Enter');
      const layer = page.getByRole(o.role).first();
      await expect(layer).toBeVisible();
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
      await expect(page).toHaveScreenshot(`open-${name}-${theme}.png`, { animations: 'disabled' });
    });
  }
}
