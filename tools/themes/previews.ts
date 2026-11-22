import { execFileSync, spawn } from 'node:child_process';
import { statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '../..');
const THEMES = ['cinematic-story', 'kawaii-explainer', 'kids-cartoon'] as const;
const WIDTH = 360;
const HEIGHT = 640;
const FPS = 30;
const FRAMES = 150; // 5 detik @ 30 fps

interface PwPage {
  goto(url: string, opts: { waitUntil: string }): Promise<unknown>;
  waitForFunction(fn: string, arg: null, opts: { timeout: number }): Promise<unknown>;
  evaluate(expr: string): Promise<unknown>;
  screenshot(opts: { type: 'png' }): Promise<Buffer>;
  close(): Promise<void>;
}
interface PwBrowser {
  newPage(opts: { viewport: { width: number; height: number }; deviceScaleFactor: number }): Promise<PwPage>;
  close(): Promise<void>;
}

const pw = createRequire(join(ROOT, 'package.json'))('@playwright/test') as { chromium: { launch(): Promise<PwBrowser> } };

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') return reject(new Error('No port'));
      srv.close((e) => (e ? reject(e) : resolve(addr.port)));
    });
    srv.on('error', reject);
  });
}

async function waitForUrl(url: string): Promise<void> {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // server masih bangun
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Vite preview server tidak siap di ${url}`);
}

function encodePngPipe(outPath: string, frames: Buffer[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'png',
      '-r', String(FPS),
      '-i', 'pipe:0',
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart',
      outPath,
    ]);
    let stderr = '';
    ff.stderr.on('data', (d: Buffer) => (stderr += d.toString()));
    ff.on('error', reject);
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exit ${code}: ${stderr.slice(-400)}`))));
    for (const buf of frames) ff.stdin.write(buf);
    ff.stdin.end();
  });
}

async function main() {
  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}/visual/index.html`;
  const vite = spawn('pnpm', ['--filter', '@gerak/engine', 'exec', 'vite', '--config', 'visual/vite.config.ts', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: ROOT,
    stdio: 'ignore',
  });
  const browser = await pw.chromium.launch();
  try {
    await waitForUrl(baseUrl);
    for (const themeId of THEMES) {
      const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
      await page.goto(`${baseUrl}?previewTheme=${themeId}&width=${WIDTH}`, { waitUntil: 'networkidle' });
      await page.waitForFunction('window.__gerakReady === true', null, { timeout: 15_000 });
      const frames: Buffer[] = [];
      for (let f = 0; f < FRAMES; f += 1) {
        await page.evaluate(`window.__gerakSetFrame(${f})`);
        frames.push(await page.screenshot({ type: 'png' }));
      }
      await page.close();
      const outPath = join(ROOT, 'packages/themes/src', themeId, 'preview.mp4');
      await encodePngPipe(outPath, frames);
      const st = statSync(outPath);
      const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_name,width,height', '-of', 'json', outPath], { encoding: 'utf8' });
      console.log(`[themes:previews] ${themeId} -> ${outPath} (${st.size} B) ${probe.replace(/\s+/g, ' ')}`);
    }
  } finally {
    await browser.close();
    vite.kill('SIGTERM');
  }
}

void main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
