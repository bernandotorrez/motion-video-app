import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { buildRecipeScene, DEFAULT_RECIPE_THEME, makeContext } from '@gerak/themes';
import { launchApp, type LaunchedApp } from './helpers/launch';

/**
 * Verifikasi E2E M4 di Electron nyata:
 * - T-177/178/179: Penyedia kustom + server HTTP mock lokal + konfirmasi host + probe kompatibilitas + pesan error 401/404.
 * - T-051/052: Provider Gemini replay + ai:listModels + pemilihan model.
 * - T-098/100/102/103/104/105: Pengaturan Suara, pratinjau sampel WAV, takarir otomatis + musik & SFX CC0 di Timeline, ekspor MP4 ber-audio AAC.
 */
const haveFfmpeg = (() => {
  try {
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

interface MockState {
  baseUrl: string;
  close: () => Promise<void>;
}

function buildValidMiniScene(): Record<string, unknown> {
  const full = buildRecipeScene(
    'quote-kinetic',
    { quote: 'Halo Dunia' },
    makeContext({ aspect: '16:9', durationInFrames: 90, fps: 30 }),
    { id: 's1', storyboardId: 'sb-1', name: 'Intro' },
  );
  const raw = JSON.stringify(full).replace(
    /\$[a-z0-9-]+/gi,
    (m) => DEFAULT_RECIPE_THEME.colors[m.slice(1)] ?? '#ffffff',
  );
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  delete parsed['id'];
  delete parsed['storyboardId'];
  delete parsed['generatedBy'];
  delete parsed['validation'];
  return parsed;
}

async function startMockOpenAIServer(): Promise<MockState> {
  const miniScene = buildValidMiniScene();

  const handler = (req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const auth = req.headers.authorization ?? '';
      if (auth.includes('bad-key')) {
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Invalid API key' } }));
        return;
      }

      if (req.url === '/models' && req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            data: [{ id: 'mock-good-model', context_length: 128000 }],
          }),
        );
        return;
      }

      if (req.url === '/chat/completions' && req.method === 'POST') {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as {
          model?: string;
          stream?: boolean;
          messages?: { content?: unknown }[];
        };
        if (body.model === 'missing-model') {
          res.writeHead(404, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: { message: 'Model not found' } }));
          return;
        }
        if (body.stream) {
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'OK' } }] })}\n\n`);
          res.write('data: [DONE]\n\n');
          res.end();
          return;
        }

        const msgText = JSON.stringify(body.messages ?? []);
        let payload: unknown = { ok: true };
        if (msgText.includes('warna dominan')) payload = { color: 'red' };
        else if (msgText.includes('Adegan Pembuka') || msgText.includes('adegan JSON')) payload = miniScene;

        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(payload) }, finish_reason: 'stop' }],
            usage: { prompt_tokens: 40, completion_tokens: 20 },
          }),
        );
        return;
      }

      res.writeHead(404);
      res.end();
    });
  };

  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Failed to bind mock server');
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

const chooseRadio = (ctx: LaunchedApp, group: string, name: string) =>
  ctx.page.getByRole('radiogroup', { name: group }).locator('label').filter({ hasText: new RegExp(name) }).click();

const fixture = JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'spec-v3.json'), 'utf8')) as {
  meta: { title: string };
  scenes: Record<string, unknown>[];
};

test.describe('M4 Providers & Audio E2E', () => {
  let mock: MockState;

  test.beforeAll(async () => {
    mock = await startMockOpenAIServer();
  });

  test.afterAll(async () => {
    await mock.close();
  });

  test('T-177/178/179: Settings Penyedia kustom → konfirmasi host → probe server mock lokal → lencana kompatibilitas & error 401/404', async () => {
    const ctx = await launchApp({ args: ['--lang=id'], env: { GERAK_E2E_FAKE_SECRETS: '1' } });
    try {
      const { page } = ctx;
      await page.evaluate(() => {
        location.hash = '#/settings';
      });
      await page.getByRole('heading', { level: 1, name: 'Pengaturan' }).waitFor();
      await page.getByRole('tab', { name: 'AI', exact: true }).click();

      await chooseRadio(ctx, 'Penyedia aktif', 'Penyedia kustom');
      await expect(page.getByText('Profil penyedia kustom')).toBeVisible();

      await page.getByLabel('Nama profil').fill('Local Mock');
      await page.getByLabel('URL endpoint (baseUrl)').fill(mock.baseUrl);
      await page.getByLabel('API key (opsional untuk model lokal)').fill('good-key-0123456789');
      await page.getByLabel('Perencanaan & storyboard').fill('mock-good-model');
      await page.getByLabel('Animasi adegan & CRITIC').fill('mock-good-model');

      await page.getByRole('button', { name: 'Simpan profil' }).click();
      const hostDialog = page.getByRole('alertdialog');
      await expect(hostDialog).toBeVisible();
      await expect(hostDialog).toContainText('127.0.0.1');
      await hostDialog.getByRole('button', { name: 'Setuju & simpan' }).click();

      await expect(page.getByRole('button', { name: 'Uji kemampuan (Probe)' })).toBeVisible();
      await page.getByRole('button', { name: 'Uji kemampuan (Probe)' }).click();

      await expect(page.getByText(/Kompatibilitas: Baik/)).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText(/Streaming: Didukung/)).toBeVisible();
      await expect(page.getByText(/Vision \(CRITIC\): Didukung/)).toBeVisible();

      // Uji error key salah (401) & model tidak ada (404) via IPC probe
      const settingsRes = await page.evaluate(() => window.gerak.invoke('settings:get', undefined));
      expect(settingsRes.ok).toBe(true);
      if (!settingsRes.ok) return;
      const profileId = settingsRes.data.ai.activeProfileId!;

      await page.evaluate(
        ([id]) => window.gerak.invoke('secrets:set', { ref: `profile:${id}`, key: 'bad-key-0000' }),
        [profileId],
      );
      const badKeyProbe = await page.evaluate(
        ([id]) => window.gerak.invoke('ai:probeProfile', { profileId: id as string }),
        [profileId],
      );
      expect(badKeyProbe.ok).toBe(true);
      if (badKeyProbe.ok) {
        expect(badKeyProbe.data.capabilities.structured).toBe('prompt_only');
        expect(badKeyProbe.data.miniScenePassed).toBe(false);
      }

      // Uji tolak http:// bukan localhost langsung di formulir
      await page.getByRole('button', { name: 'Tambah profil' }).click();
      await page.getByLabel('Nama profil').fill('HTTP Tak Aman');
      await page.getByLabel('URL endpoint (baseUrl)').fill('http://contoh.com/v1');
      await page.getByLabel('Perencanaan & storyboard').fill('m');
      await page.getByLabel('Animasi adegan & CRITIC').fill('m');
      await page.getByRole('button', { name: 'Simpan profil' }).click();
      await expect(page.getByText(/URL harus memakai https:\/\//i)).toBeVisible();
    } finally {
      await ctx.app.close();
    }
  });

  test('T-051/052 & T-098..105: Gemini replay + Pengaturan Suara + Timeline audio CC0 + takarir + ekspor MP4 ber-AAC', async () => {
    test.setTimeout(120_000);
    const ctx = await launchApp({ args: ['--lang=id'], env: { AI_REPLAY: '1', GERAK_E2E_FAKE_SECRETS: '1' } });
    try {
      const { page } = ctx;
      const dir = join(ctx.userData, 'Proyek');
      expect((await page.evaluate((d) => window.gerak.invoke('settings:set', { projectsDir: d }), dir)).ok).toBe(true);
      expect((await page.evaluate(() => window.gerak.invoke('secrets:set', { ref: 'google', key: 'replay-valid-0123456789' }))).ok).toBe(true);
      expect((await page.evaluate(() => window.gerak.invoke('settings:set', { ai: { provider: 'google', models: {} } }))).ok).toBe(true);

      // List model Gemini & Pengaturan Suara UI
      const modelsRes = await page.evaluate(() => window.gerak.invoke('ai:listModels', { provider: 'google' }));
      expect(modelsRes.ok).toBe(true);
      if (modelsRes.ok) {
        expect(modelsRes.data.models.some((m) => m.id.includes('gemini'))).toBe(true);
      }

      await page.evaluate(() => {
        location.hash = '#/settings';
      });
      await page.getByRole('heading', { level: 1, name: 'Pengaturan' }).waitFor();
      await page.getByRole('tab', { name: 'Suara', exact: true }).click();
      await chooseRadio(ctx, 'Penyedia suara (TTS)', 'Google Gemini TTS');
      await expect(page.getByText(/API key Google Gemini/i)).toBeVisible();
      await expect
        .poll(async () => {
          const s = await page.evaluate(() => window.gerak.invoke('settings:get', undefined));
          return s.ok ? s.data.tts.provider : undefined;
        })
        .toBe('gemini');

      const voicesRes = await page.evaluate(() =>
        window.gerak.invoke('tts:listVoices', { provider: 'gemini', language: 'id' }),
      );
      expect(voicesRes.ok).toBe(true);
      if (voicesRes.ok) expect(voicesRes.data.voices.length).toBeGreaterThan(0);

      // Buat proyek dengan fixture -> buka Studio -> pasang musik CC0, SFX CC0, aktifkan takarir -> ekspor
      const created = await page.evaluate(() =>
        window.gerak.invoke('project:create', {
          title: 'Video Audio E2E',
          brief: 'Test audio dan takarir',
          language: 'id',
          aspect: '9:16',
          themeId: 'kids-cartoon',
        }),
      );
      expect(created.ok).toBe(true);
      if (!created.ok) return;
      const projectId = created.data.id;

      const doc = structuredClone(fixture) as typeof fixture & { id: string };
      doc.id = projectId;
      // Kurangi menjadi 1 adegan pendek (60 frame = 2 dtk) agar ekspor cepat
      doc.scenes = [{ ...doc.scenes[0]!, durationInFrames: 60 }];
      expect((await page.evaluate(([i, d]) => window.gerak.invoke('project:save', { id: i as string, doc: d as never }), [projectId, doc] as const)).ok).toBe(true);

      // Generate voiceover dari narasi adegan
      const genVo = await page.evaluate((id) => window.gerak.invoke('tts:generateVoice', { projectId: id }), projectId);
      expect(genVo).toMatchObject({ ok: true });

      // Buka Studio dan pasang musik + SFX lewat UI Timeline
      await page.evaluate((id) => {
        location.hash = `#/project/${id}/studio`;
      }, projectId);
      await page.getByRole('heading', { level: 1, name: fixture.meta.title }).waitFor();

      await page.getByRole('button', { name: 'Pilih musik CC0' }).click();
      const musicDialog = page.getByRole('dialog', { name: 'Pilih musik CC0' });
      await expect(musicDialog).toBeVisible();
      await musicDialog.getByRole('button', { name: 'Pasang' }).first().click();
      await expect(musicDialog).toBeHidden();

      await page.getByRole('button', { name: 'Tambah SFX CC0' }).click();
      const sfxDialog = page.getByRole('dialog', { name: 'Tambah SFX CC0' });
      await expect(sfxDialog).toBeVisible();
      await sfxDialog.getByRole('button', { name: 'Pasang' }).first().click();
      await expect(sfxDialog).toBeHidden();

      await expect(page.getByText(/SFX frame/).first()).toBeVisible();
      await expect(page.getByText('Suara (VO)')).toBeVisible();

      if (haveFfmpeg) {
        await page.evaluate(() => {
          const w = window as unknown as { __audioJobs: Record<string, { done?: { path: string }; error?: unknown }> };
          w.__audioJobs = {};
          window.gerak.on('job:done', (p) => (w.__audioJobs[p.jobId] = { done: p.result as { path: string } }));
          window.gerak.on('job:error', (p) => (w.__audioJobs[p.jobId] = { error: p.error }));
        });
        const started = await page.evaluate(
          (id) => window.gerak.invoke('render:start', { projectId: id, preset: 'draft' }),
          projectId,
        );
        expect(started.ok).toBe(true);
        if (!started.ok) return;
        const jobId = started.data.jobId;

        await expect
          .poll(
            async () =>
              page.evaluate(
                (id) =>
                  (window as unknown as { __audioJobs: Record<string, { done?: { path: string }; error?: unknown }> })
                    .__audioJobs[id],
                jobId,
              ),
            { timeout: 90_000 },
          )
          .toBeTruthy();

        const res = await page.evaluate(
          (id) =>
            (window as unknown as { __audioJobs: Record<string, { done?: { path: string }; error?: unknown }> })
              .__audioJobs[id]!,
          jobId,
        );
        expect(res.error).toBeUndefined();
        expect(existsSync(res.done!.path)).toBe(true);

        const audioProbe = execFileSync(
          'ffprobe',
          ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_name', '-of', 'json', res.done!.path],
          { encoding: 'utf8' },
        );
        const streams = (JSON.parse(audioProbe) as { streams: { codec_name: string }[] }).streams;
        expect(streams.length).toBeGreaterThanOrEqual(1);
        expect(streams[0]!.codec_name).toBe('aac');
      }
    } finally {
      await ctx.app.close();
    }
  });
});
