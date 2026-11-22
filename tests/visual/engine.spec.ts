import { expect, test, type Page } from '@playwright/test';
import { CASES } from '../../packages/engine/visual/cases';

/** Daftar kasus dibaca dari halaman uji agar tidak ada dua sumber kebenaran. */
async function caseIds(page: Page): Promise<string[]> {
  await page.goto('/');
  return page.evaluate(() => window.__gerakCaseIds ?? []);
}

test('harness memuat daftar kasus (≥ 15 baseline)', async ({ page }) => {
  const ids = await caseIds(page);
  expect(ids.length).toBeGreaterThanOrEqual(15);
  expect(new Set(ids).size).toBe(ids.length);
});

// Impor langsung berkas kasus = sumber yang sama dengan halaman uji.
const ids = CASES.map((c) => c.id);

for (const id of ids) {
  test(`visual: ${id}`, async ({ page }) => {
    await page.goto(`/?case=${id}`);
    await page.waitForFunction(() => window.__gerakReady === true);
    const warnings = await page.evaluate(() => window.__gerakWarnings ?? []);
    expect(warnings, 'engine tidak boleh melaporkan peringatan pada kasus visual').toEqual([]);
    await expect(page.locator('[data-gk-composition]')).toHaveScreenshot(`${id}.png`);
  });
}
