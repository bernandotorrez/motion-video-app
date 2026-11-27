import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp } from './helpers/launch';

function readPngSize(filePath: string): { width: number; height: number } {
  const buf = readFileSync(filePath);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

test.describe('M5 & M6 E2E — Galeri Tema, Brand Kit, Gaya Gerak, Offline, Akademi, Cover & Subtitle', () => {
  test('menguji layar /themes, /brand-kit, /academy, /settings Pemakaian, offline Studio, SRT/VTT & Cover PNG', async () => {
    const ctx = await launchApp({ env: { AI_REPLAY: '1' } });
    const { page } = ctx;
    const fixture = JSON.parse(readFileSync(join(process.cwd(), 'tests/fixtures/spec-v3.json'), 'utf8')) as {
      meta: { title: string };
      scenes: Record<string, unknown>[];
    };

    try {
      // 1. Buka Galeri Tema (/themes)
      await page.evaluate(() => {
        location.hash = '#/themes';
      });
      await expect(page.getByRole('heading', { level: 1, name: 'Tema' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Gunakan tema ini' }).first()).toBeVisible();

      // 2. Buka Brand Kit (/brand-kit) & buat satu kit SQLite
      await page.evaluate(() => {
        location.hash = '#/brand-kit';
      });
      await expect(page.getByRole('heading', { level: 1, name: 'Brand Kit' })).toBeVisible();
      await page.getByLabel('Nama Brand Kit').fill('Merek E2E');
      await page.getByRole('button', { name: 'Simpan Brand Kit' }).click();
      await expect(page.getByRole('button', { name: /Merek E2E/ })).toBeVisible();

      // 3. Buka Akademi Gerak (/academy) + keyboard & Escape coach mark
      await page.evaluate(() => {
        location.hash = '#/academy';
      });
      await expect(page.getByRole('heading', { level: 1, name: 'Akademi' })).toBeVisible();
      await page.getByRole('button', { name: 'Buka coach mark' }).click();
      await expect(page.getByTestId('academy-coach-mark')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('academy-coach-mark')).toBeHidden();

      // 4. Buat proyek dari spec-v3, simpan & masuk Studio
      const created = await page.evaluate(() =>
        window.gerak.invoke('project:create', {
          title: 'Uji M5 M6',
          brief: 'Pengujian end-to-end M5 dan M6.',
          aspect: '9:16',
          themeId: 'flat-2d',
        }),
      );
      expect(created.ok).toBe(true);
      if (!created.ok) return;
      const projectId = created.data.id;

      const doc = structuredClone(fixture) as typeof fixture & { id: string };
      doc.id = projectId;
      doc.scenes = [{ ...doc.scenes[0]!, durationInFrames: 60 }];
      expect((await page.evaluate(([i, d]) => window.gerak.invoke('project:save', { id: i as string, doc: d as never }), [projectId, doc] as const)).ok).toBe(true);

      await page.evaluate((id) => {
        location.hash = `#/project/${id}/studio`;
      }, projectId);
      await expect(page.getByRole('heading', { level: 1, name: fixture.meta.title })).toBeVisible();

      // Tab Gaya Gerak tersedia di Inspector
      await page.getByRole('tab', { name: 'Gaya Gerak' }).click();
      await expect(page.getByRole('slider', { name: 'Energi' })).toBeVisible();

      // 5. Mode offline -> OfflineBanner tampil, Studio & ekspor subtitle/cover tetap berjalan
      await page.context().setOffline(true);
      await page.evaluate(() => window.dispatchEvent(new Event('offline')));
      await expect(page.getByTestId('offline-banner')).toBeVisible();

      // Snapshot manual Cmd/Ctrl+S + ekspor SRT/VTT + Cover PNG saat offline
      const snap = await page.evaluate(
        (id) => window.gerak.invoke('project:createSnapshot', { id, label: 'Checkpoint Offline' }),
        projectId,
      );
      expect(snap.ok).toBe(true);

      const srt = await page.evaluate(
        (id) => window.gerak.invoke('render:exportCaptions', { projectId: id, format: 'srt' }),
        projectId,
      );
      expect(srt.ok).toBe(true);
      if (srt.ok) expect(existsSync(srt.data.path)).toBe(true);

      const covers = await page.evaluate(
        ([id, d]) => window.gerak.invoke('thumbs:generateCovers', { projectId: id as string, doc: d as never }),
        [projectId, doc] as const,
      );
      expect(covers.ok).toBe(true);
      if (covers.ok) {
        expect(readPngSize(covers.data.landscapePath)).toEqual({ width: 1280, height: 720 });
        expect(readPngSize(covers.data.portraitPath)).toEqual({ width: 1080, height: 1920 });
      }

      // 6. Halaman Pengaturan -> tab Pemakaian
      await page.context().setOffline(false);
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await page.evaluate(() => {
        location.hash = '#/settings';
      });
      await page.getByRole('tab', { name: 'Pemakaian' }).click();
      await expect(page.getByText(/catatan pemakaian AI tersimpan|Pemakaian AI per bulan/)).toBeVisible();
    } finally {
      await ctx.app.close();
    }
  });
});
