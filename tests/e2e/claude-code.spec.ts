import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { axeViolations, setTheme } from './helpers/axe';
import { launchApp } from './helpers/launch';

/** Pemasangan skill Claude Code (T-181 Task 8) di Electron nyata dengan HOME terisolasi: tidak menyentuh ~/.claude pengguna. */
test('claudeCode:status/installSkill: terpasang di jalur tetap, tidak menimpa ubahan pengguna tanpa persetujuan, cadangan .bak', async () => {
  const home = mkdtempSync(join(tmpdir(), 'gerak-home-'));
  const app = await launchApp({ args: ['--lang=id'], env: { HOME: home, USERPROFILE: home } });
  try {
    const target = join(home, '.claude', 'skills', 'gerak', 'SKILL.md');
    const status = () => app.page.evaluate(() => window.gerak.invoke('claudeCode:status'));
    const install = (overwrite?: boolean) => app.page.evaluate((o) => window.gerak.invoke('claudeCode:installSkill', o === undefined ? {} : { overwrite: o }), overwrite);

    const first = await status();
    expect(first.ok && first.data).toMatchObject({ state: 'missing', targetPath: target });
    if (first.ok) expect(first.data.command).toMatch(/^claude mcp add --scope user gerak -- ".+" (".+" )?--mcp$/);

    const done = await install();
    expect(done.ok && done.data).toMatchObject({ written: true });
    expect(readFileSync(target, 'utf8')).toContain('gerak_guide');
    const current = await status();
    expect(current.ok && current.data.state).toBe('current');

    writeFileSync(target, `${readFileSync(target, 'utf8')}\n<!-- catatan saya -->\n`);
    const modified = await status();
    expect(modified.ok && modified.data.state).toBe('modified');
    const refused = await install();
    expect(refused.ok && refused.data).toMatchObject({ written: false, reason: 'exists-modified' });
    expect(readFileSync(target, 'utf8')).toContain('catatan saya');
    const forced = await install(true);
    expect(forced.ok && forced.data.written).toBe(true);
    expect(readFileSync(`${target}.bak`, 'utf8')).toContain('catatan saya');
    expect(readFileSync(target, 'utf8')).not.toContain('catatan saya');

    const bad = await app.page.evaluate(() => window.gerak.invoke('claudeCode:installSkill', { path: '/etc/passwd' } as never));
    expect(bad.ok).toBe(false);
    expect(existsSync(join(home, '.claude', '.claude.json'))).toBe(false);
  } finally {
    await app.app.close();
  }
});

test('Pengaturan → Claude Code: tampil lengkap (status, jalur, perintah) dan lolos axe termasuk kontras di 3 tema', async () => {
  const home = mkdtempSync(join(tmpdir(), 'gerak-home-'));
  const app = await launchApp({ args: ['--lang=id'], env: { HOME: home, USERPROFILE: home } });
  try {
    const { page } = app;
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    await page.getByRole('heading', { level: 1, name: 'Pengaturan' }).waitFor();
    await page.getByRole('tab', { name: 'Claude Code', exact: true }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Claude Code' })).toBeVisible();
    await expect(page.getByText('Belum terpasang')).toBeVisible();
    await expect(page.getByText(join(home, '.claude', 'skills', 'gerak', 'SKILL.md'))).toBeVisible();
    await expect(page.getByLabel('Perintah pemasangan')).toContainText('claude mcp add --scope user gerak --');
    await page.getByRole('button', { name: 'Pasang skill' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText(join(home, '.claude', 'skills', 'gerak', 'SKILL.md'));
    await page.screenshot({ path: join(tmpdir(), 'gerak-claude-code-dialog.png') });
    await dialog.getByRole('button', { name: 'Setuju' }).click();
    await expect(page.getByText('Skill terpasang.')).toBeVisible();
    await expect(page.getByText(/versi 1 \(terbaru\)/)).toBeVisible();
    for (const theme of ['dark', 'light', 'hc']) {
      await setTheme(page, theme);
      expect(await axeViolations(page), theme).toEqual([]);
    }
    await page.screenshot({ path: join(tmpdir(), 'gerak-claude-code-section.png') });
  } finally {
    await app.app.close();
  }
});
