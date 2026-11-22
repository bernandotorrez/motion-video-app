import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

/** Alur Ekspor dari UI sampai berkas MP4 (T-090/T-091/T-093), dengan ffmpeg dan jendela render nyata. */
const haveFfmpeg = (() => {
  try {
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
test.skip(!haveFfmpeg, 'ffmpeg/ffprobe tidak ada di PATH');

const fixture = JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'spec-v1.json'), 'utf8')) as { meta: { title: string }; scenes: Record<string, unknown>[] };

/** Tangkapan layar hanya bila diminta (inspeksi manual): `GERAK_E2E_SHOTS=<folder>`. */
const shot = async (page: Page, name: string) => {
  const dir = process.env['GERAK_E2E_SHOTS'];
  if (dir) await page.screenshot({ path: join(dir, `${name}.png`) });
};

const probe = (file: string) => {
  const out = execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,pix_fmt,width,height,nb_read_frames,duration', '-of', 'json', file], { encoding: 'utf8' });
  return (JSON.parse(out) as { streams: Record<string, string | number>[] }).streams[0]!;
};

async function makeProject(page: Page, projectsDir: string, edit?: (d: typeof fixture & { id: string }) => void): Promise<{ id: string; rendersDir: string }> {
  await page.evaluate((d) => window.gerak.invoke('settings:set', { projectsDir: d }), projectsDir);
  const created = await page.evaluate(() => window.gerak.invoke('project:create', { title: 'Ekspor UI', brief: 'x', language: 'id', aspect: '9:16', themeId: 'kids-cartoon' }));
  if (!created.ok) throw new Error('project:create gagal');
  const id = created.data.id;
  const doc = structuredClone(fixture) as typeof fixture & { id: string };
  doc.id = id;
  edit?.(doc);
  const saved = await page.evaluate(([i, d]) => window.gerak.invoke('project:save', { id: i as string, doc: d as never }), [id, doc] as const);
  if (!saved.ok) throw new Error('project:save gagal');
  return { id, rendersDir: join(projectsDir, readdirSync(projectsDir).find((n) => n.endsWith(id))!, 'renders') };
}

const openStudio = async (page: Page, id: string) => {
  await page.evaluate((i) => {
    location.hash = `#/project/${i}/studio`;
  }, id);
  await page.getByRole('heading', { level: 1, name: fixture.meta.title }).waitFor();
};

test.describe('UI ekspor', () => {
  let ctx: LaunchedApp;
  test.beforeAll(async () => {
    ctx = await launchApp({ args: ['--lang=id'], env: { GERAK_E2E_FAKE_SECRETS: '1' } });
  });
  test.afterAll(async () => {
    await ctx.app.close();
  });

  test('AC: Ctrl+E membuka dialog; pilih Draf → Mulai ekspor → panel antrean menampilkan progres lalu "Video siap"; MP4 ada dan durasinya benar', async () => {
    const { page } = ctx;
    const { id, rendersDir } = await makeProject(page, join(ctx.userData, 'Proyek'));
    await openStudio(page, id);
    await page.keyboard.press('Control+e');
    const dialog = page.getByRole('dialog', { name: 'Ekspor video' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('radio', { name: /Draf/ }).check({ force: true }).catch(async () => dialog.getByText('Draf', { exact: true }).click());
    await expect(dialog.getByText(/720 × 1280 · 30 fps · 0:06/)).toBeVisible();
    await shot(page, 'export-dialog');
    await dialog.getByRole('button', { name: 'Mulai ekspor' }).click();
    await expect(dialog).toBeHidden();

    const panel = page.getByRole('region', { name: 'Antrean ekspor' });
    await expect(panel).toBeVisible();
    await expect(panel.getByText('Video siap', { exact: true })).toBeVisible({ timeout: 90_000 });
    await expect(panel.getByRole('status')).toContainText('Video siap: Kerajaan Sriwijaya');
    await shot(page, 'export-queue');

    const files = readdirSync(rendersDir).filter((f) => f.endsWith('.mp4'));
    expect(files).toHaveLength(1);
    const s = probe(join(rendersDir, files[0]!));
    expect(s).toMatchObject({ codec_name: 'h264', pix_fmt: 'yuv420p', width: 720, height: 1280, nb_read_frames: '165' });
    expect(Math.abs(Number(s['duration']) - 5.5)).toBeLessThan(1 / 30 + 1e-3);
    expect(readdirSync(rendersDir).filter((f) => f.startsWith('.work-') || f.endsWith('.part'))).toEqual([]);

    await panel.getByRole('button', { name: 'Singkirkan' }).click();
    await expect(panel).toBeHidden();
  });
});

test('AC (T-093): proses dimatikan paksa di tengah → dialog Ekspor menawarkan lanjut; ekspor melanjutkan potongan yang selesai dan MP4 akhir lengkap', async () => {
  test.setTimeout(240_000);
  const first = await launchApp({ args: ['--lang=id'], env: { GERAK_E2E_FAKE_SECRETS: '1' } });
  const userData = first.userData;
  const projectsDir = join(userData, 'Proyek');
  const { id, rendersDir } = await makeProject(first.page, projectsDir, (d) => {
    // 8 adegan × 150 frame = 8 potongan; satu pekerja agar ada waktu untuk mematikan proses setelah beberapa potongan selesai.
    d.scenes = Array.from({ length: 8 }, (_, i) => ({ ...d.scenes[0]!, id: i === 0 ? (d.scenes[0]!['id'] as string) : `lanjut${i}x`, durationInFrames: 150 }));
  });
  await first.page.evaluate(() => window.gerak.invoke('settings:set', { render: { workers: 1 } }));
  const started = await first.page.evaluate(([i]) => window.gerak.invoke('render:start', { projectId: i as string, preset: 'draft' }), [id] as const);
  expect(started.ok).toBe(true);
  const work = join(rendersDir, '.work-draft');
  await expect.poll(() => (existsSync(work) ? readdirSync(work).filter((f) => /^chunk-\d+\.mp4$/.test(f)).length : 0), { timeout: 120_000 }).toBeGreaterThanOrEqual(2);
  first.app.process().kill('SIGKILL'); // mati mendadak: tak ada kesempatan membersihkan
  await new Promise((r) => setTimeout(r, 1500));
  const leftover = readdirSync(work).filter((f) => /^chunk-\d+\.mp4$/.test(f)).length;
  expect(leftover).toBeGreaterThanOrEqual(2);
  expect(existsSync(join(work, 'manifest.json'))).toBe(true);

  const second = await launchApp({ args: ['--lang=id'], env: { GERAK_E2E_FAKE_SECRETS: '1' }, userDataDir: userData });
  try {
    const { page } = second;
    await openStudio(page, id);
    await page.keyboard.press('Control+e');
    const dialog = page.getByRole('dialog', { name: 'Ekspor video' });
    await dialog.getByText('Draf', { exact: true }).click();
    const resume = dialog.getByRole('switch', { name: /Lanjutkan ekspor sebelumnya/ });
    await expect(resume).toBeVisible();
    await expect(resume).toBeChecked();
    await dialog.getByRole('button', { name: 'Mulai ekspor' }).click();
    const panel = page.getByRole('region', { name: 'Antrean ekspor' });
    await expect(panel.getByText('Video siap', { exact: true })).toBeVisible({ timeout: 180_000 });
    const mp4 = readdirSync(rendersDir).filter((f) => f.endsWith('.mp4'));
    expect(mp4).toHaveLength(1);
    expect(probe(join(rendersDir, mp4[0]!))).toMatchObject({ codec_name: 'h264', nb_read_frames: '1200', width: 720, height: 1280 });
    expect(existsSync(work)).toBe(false);
  } finally {
    await second.app.close();
  }
});
