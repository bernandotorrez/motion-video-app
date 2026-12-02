#!/usr/bin/env node
/**
 * Gerak Motion Frame-Perfect Renderer & Visual QA Tool (render.mjs)
 *
 * Modes:
 *   1. Visual QA mode (--qa): captures 1 crisp PNG per scene (at mid-beat) so the AI
 *      can visually inspect typography, contrast, layout, and captions BEFORE rendering MP4!
 *   2. Full MP4 export: drives window.__GERAK_SEEK__(t) at exact 30fps, pipes raw PNG frames
 *      into FFmpeg H.264 (yuv420p, crf 18), and mixes Voiceover + Auto-Ducked Ambient BGM + SFX!
 *
 * Usage:
 *   node render.mjs --html ./scene.html --qa ./qa --times "1.8,6.2,11.0,15.5"
 *   node render.mjs --html ./scene.html --out ./output.mp4 --timings ./audio/timings.json --mood cinematic
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) args[k] = true;
      else {
        args[k] = next;
        i++;
      }
    }
  }
  return args;
}

function findSystemChrome() {
  const candidates =
    process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
          '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
          '/Applications/Chromium.app/Contents/MacOS/Chromium',
        ]
      : process.platform === 'win32'
        ? [
            'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
            'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
            'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
          ]
        : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return undefined;
}

/**
 * Generates a warm, studio-grade ambient background bed + transition whooshes using FFmpeg
 * (100% copyright-free, zero external files needed, gently ducked under voiceover!).
 */
function buildMasterAudio({ durationSec, timingsPath, mood = 'cinematic', enableBgm = true, enableSfx = true, outAudioPath }) {
  const timings = timingsPath && existsSync(timingsPath) ? JSON.parse(readFileSync(timingsPath, 'utf8')) : null;
  const voiceWav = timings?.voiceoverWav && existsSync(timings.voiceoverWav) ? timings.voiceoverWav : null;
  const scenes = timings?.scenes || [];

  // If user disabled Voiceover, BGM, AND SFX → return null (video-only silent MP4)
  if (!voiceWav && !enableBgm && !enableSfx) {
    return null;
  }

  // Chord harmonics for subtle warm ambient music bed (never overpowering voiceover)
  const moodExpr =
    mood === 'playful'
      ? '0.18*sin(2*PI*261.63*t)+0.14*sin(2*PI*329.63*t)+0.12*sin(2*PI*392.00*t)+0.08*sin(2*PI*523.25*t)*(0.6+0.4*sin(2*PI*1.5*t))'
      : mood === 'tech'
        ? '0.20*sin(2*PI*110*t)+0.12*sin(2*PI*164.81*t)+0.10*sin(2*PI*220*t)*(0.7+0.3*sin(2*PI*0.8*t))+0.06*sin(2*PI*329.63*t)'
        : // cinematic: warm D-minor / Nusantara pentatonic drone with slow breathing swell
          '0.22*sin(2*PI*73.42*t)+0.16*sin(2*PI*110.00*t)+0.12*sin(2*PI*146.83*t)*(0.75+0.25*sin(2*PI*0.22*t))+0.09*sin(2*PI*220.00*t)*(0.6+0.4*sin(2*PI*0.35*t))+0.05*sin(2*PI*293.66*t)*(0.5+0.5*sin(2*PI*0.18*t))';

  const bgmPath = `${outAudioPath}.bgm.wav`;
  if (enableBgm) {
    const fadeOutStart = Math.max(0.2, durationSec - 1.2);
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        `aevalsrc='${moodExpr}':s=44100:d=${durationSec.toFixed(3)}`,
        '-af',
        `lowpass=f=680,aecho=0.8:0.75:90|140:0.25|0.18,volume=0.14,afade=t=in:st=0:d=0.8,afade=t=out:st=${fadeOutStart.toFixed(3)}:d=1.1`,
        '-ac',
        '2',
        bgmPath,
      ],
      { stdio: 'ignore' },
    );
  }

  // Build subtle transition whoosh SFX at each scene change (after scene 0) when enabled
  const transitionTimes = enableSfx ? scenes.slice(1).map((s) => Math.max(0, Number(s.startSec) - 0.12)) : [];
  const baseInputsCount = (voiceWav ? 1 : 0) + (enableBgm ? 1 : 0);
  const sfxInputs = [];
  const sfxFilters = [];
  transitionTimes.forEach((ts, idx) => {
    const sfxFile = `${outAudioPath}.sfx${idx}.wav`;
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'anoisesrc=color=pink:duration=0.38:sample_rate=44100',
        '-af',
        'bandpass=f=520:width_type=h:w=420,afade=t=in:st=0:d=0.14,afade=t=out:st=0.16:d=0.22,volume=0.28',
        '-ac',
        '2',
        sfxFile,
      ],
      { stdio: 'ignore' },
    );
    sfxInputs.push('-i', sfxFile);
    const delayMs = Math.round(ts * 1000);
    sfxFilters.push(`[${baseInputsCount + idx}:a]adelay=${delayMs}|${delayMs}[sfx${idx}]`);
  });

  // Case A: Voiceover ONLY (no BGM, no SFX)
  if (voiceWav && !enableBgm && !sfxInputs.length) {
    execFileSync('ffmpeg', ['-y', '-i', voiceWav, '-t', durationSec.toFixed(3), '-c:a', 'aac', '-b:a', '192k', outAudioPath], { stdio: 'ignore' });
    return outAudioPath;
  }

  // Case B: Voiceover + SFX (no BGM)
  if (voiceWav && !enableBgm && sfxInputs.length) {
    const labels = ['[0:a]', ...transitionTimes.map((_, i) => `[sfx${i}]`)].join('');
    execFileSync(
      'ffmpeg',
      ['-y', '-i', voiceWav, ...sfxInputs, '-filter_complex', `${sfxFilters.join(';')};${labels}amix=inputs=${transitionTimes.length + 1}:duration=longest:normalize=0,alimiter=limit=0.95[out]`, '-map', '[out]', '-t', durationSec.toFixed(3), '-c:a', 'aac', '-b:a', '192k', outAudioPath],
      { stdio: 'ignore' },
    );
    return outAudioPath;
  }

  // Case C: SFX ONLY (no Voiceover, no BGM)
  if (!voiceWav && !enableBgm && sfxInputs.length) {
    const silencePath = `${outAudioPath}.bgm.wav`;
    execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', durationSec.toFixed(3), silencePath], { stdio: 'ignore' });
    const shiftedSfx = transitionTimes.map((ts, idx) => `[${idx + 1}:a]adelay=${Math.round(ts * 1000)}|${Math.round(ts * 1000)}[sfx${idx}]`);
    const labels = ['[0:a]', ...transitionTimes.map((_, i) => `[sfx${i}]`)].join('');
    execFileSync(
      'ffmpeg',
      ['-y', '-i', silencePath, ...sfxInputs, '-filter_complex', `${shiftedSfx.join(';')};${labels}amix=inputs=${transitionTimes.length + 1}:duration=first:normalize=0[out]`, '-map', '[out]', '-c:a', 'aac', '-b:a', '192k', outAudioPath],
      { stdio: 'ignore' },
    );
    return outAudioPath;
  }

  // Case D: BGM (+ optional SFX), no Voiceover
  if (!voiceWav) {
    if (!sfxInputs.length) {
      execFileSync('ffmpeg', ['-y', '-i', bgmPath, '-c:a', 'aac', '-b:a', '192k', outAudioPath], { stdio: 'ignore' });
      return outAudioPath;
    }
    const labels = ['[0:a]', ...transitionTimes.map((_, i) => `[sfx${i}]`)].join('');
    execFileSync(
      'ffmpeg',
      ['-y', '-i', bgmPath, ...sfxInputs, '-filter_complex', `${sfxFilters.join(';')};${labels}amix=inputs=${transitionTimes.length + 1}:duration=first:normalize=0[out]`, '-map', '[out]', '-c:a', 'aac', '-b:a', '192k', outAudioPath],
      { stdio: 'ignore' },
    );
    return outAudioPath;
  }

  // Case E: Voiceover + Sidechain-Ducked BGM (+ optional SFX)
  const filterParts = [
    '[0:a]asplit=2[vo_mix][vo_sc]',
    '[1:a][vo_sc]sidechaincompress=threshold=0.02:ratio=6:attack=35:release=380[bgm_duck]',
    ...sfxFilters,
  ];
  const mixInputs = ['[vo_mix]', '[bgm_duck]', ...transitionTimes.map((_, i) => `[sfx${i}]`)];
  filterParts.push(`${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=longest:normalize=0,alimiter=limit=0.95[out]`);

  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      voiceWav,
      '-i',
      bgmPath,
      ...sfxInputs,
      '-filter_complex',
      filterParts.join(';'),
      '-map',
      '[out]',
      '-t',
      durationSec.toFixed(3),
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      outAudioPath,
    ],
    { stdio: 'ignore' },
  );
  return outAudioPath;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.html) {
    console.error('Usage: node render.mjs --html <scene.html> (--qa <qaDir> | --out <video.mp4>) [--timings timings.json] [--width 1080 --height 1920 --fps 30]');
    process.exit(1);
  }

  const htmlPath = resolve(args.html);
  const url = `${pathToFileURL(htmlPath).href}?capture=1`;
  const executablePath = findSystemChrome();

  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args: ['--no-sandbox', '--disable-gpu-sandbox', '--font-render-hinting=none', '--disable-dev-shm-usage'],
  });

  try {
    // First open at provisional size to read __GERAK_META__ (or override via CLI)
    const initW = Number(args.width || 1080);
    const initH = Number(args.height || 1920);
    const page = await browser.newPage({ viewport: { width: initW, height: initH }, deviceScaleFactor: 1 });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => window.__GERAK_READY__);

    const meta = await page.evaluate(() => window.__GERAK_META__ || {});
    const width = Number(args.width || meta.width || 1080);
    const height = Number(args.height || meta.height || 1920);
    const fps = Number(args.fps || meta.fps || 30);
    const duration = Number(args.duration || meta.duration || 16);

    if (width !== initW || height !== initH) {
      await page.setViewportSize({ width, height });
    }

    // Wait 1 extra paint for webfonts to settle sharply
    await page.evaluate(async () => {
      if (document.fonts) await document.fonts.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });

    // MODE 1: Visual QA snapshots
    if (args.qa) {
      const qaDir = resolve(args.qa);
      mkdirSync(qaDir, { recursive: true });
      const multi = Boolean(args['qa-multi']);
      const wantSheet = multi || Boolean(args.sheet);
      let shots = [];

      if (args.times) {
        shots = String(args.times)
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isFinite(n))
          .map((t, idx) => ({ scene: idx + 1, name: `qa-scene-${idx + 1}.png`, t }));
      } else if (args.timings && existsSync(resolve(args.timings))) {
        const tm = JSON.parse(readFileSync(resolve(args.timings), 'utf8'));
        const scenes = tm.scenes || [];
        if (multi) {
          scenes.forEach((s, idx) => {
            shots.push({ scene: idx + 1, beat: 'early', name: `qa-scene-${idx + 1}a.png`, t: Number((s.startSec + s.durationSec * 0.28).toFixed(2)) });
            shots.push({ scene: idx + 1, beat: 'late', name: `qa-scene-${idx + 1}b.png`, t: Number((s.startSec + s.durationSec * 0.78).toFixed(2)) });
          });
        } else {
          shots = scenes.map((s, idx) => ({ scene: idx + 1, name: `qa-scene-${idx + 1}.png`, t: Number((s.startSec + s.durationSec * 0.52).toFixed(2)) }));
        }
      } else {
        shots = [0.15, 0.38, 0.62, 0.85].map((r, idx) => ({ scene: idx + 1, name: `qa-scene-${idx + 1}.png`, t: Number((duration * r).toFixed(2)) }));
      }

      const files = [];
      for (const sh of shots) {
        await page.evaluate((sec) => window.__GERAK_SEEK__(sec), sh.t);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const outPng = join(qaDir, sh.name);
        await page.screenshot({ path: outPng, type: 'png' });
        files.push({ scene: sh.scene, ...(sh.beat ? { beat: sh.beat } : {}), timeSec: sh.t, path: outPng });
      }

      let sheetPath = null;
      if (wantSheet && files.length >= 2) {
        sheetPath = join(qaDir, 'qa-sheet.png');
        const inputs = files.flatMap((f) => ['-i', f.path]);
        const scales = files.map((_, i) => `[${i}:v]scale=-2:480[v${i}]`).join(';');
        const stack = `${files.map((_, i) => `[v${i}]`).join('')}hstack=inputs=${files.length}[out]`;
        execFileSync('ffmpeg', ['-y', ...inputs, '-filter_complex', `${scales};${stack}`, '-map', '[out]', sheetPath], { stdio: 'ignore' });
      }

      console.log(JSON.stringify({ ok: true, mode: 'qa', width, height, duration, ...(sheetPath ? { sheetPath } : {}), files }, null, 2));
      return;
    }

    // MODE 2: Full Frame-Perfect HD MP4 Render
    const outMp4 = resolve(args.out || './output.mp4');
    mkdirSync(dirname(outMp4), { recursive: true });

    const totalFrames = Math.max(1, Math.ceil(duration * fps));
    const enableBgm = args.bgm !== 'no' && args.bgm !== 'false' && !args['no-bgm'];
    const enableSfx = args.sfx !== 'no' && args.sfx !== 'false' && !args['no-sfx'];
    const audioM4a = `${outMp4}.mix.m4a`;
    const builtAudio = buildMasterAudio({
      durationSec: duration,
      timingsPath: args.timings ? resolve(args.timings) : undefined,
      mood: args.mood || 'cinematic',
      enableBgm,
      enableSfx,
      outAudioPath: audioM4a,
    });

    const ffmpegArgs = [
      '-y',
      '-f',
      'image2pipe',
      '-vcodec',
      'mjpeg',
      '-r',
      String(fps),
      '-i',
      'pipe:0',
      ...(builtAudio ? ['-i', builtAudio] : []),
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      ...(builtAudio ? ['-c:a', 'aac', '-b:a', '192k', '-shortest'] : []),
      '-movflags',
      '+faststart',
      outMp4,
    ];

    const ff = spawn('ffmpeg', ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
    let ffErr = '';
    ff.stderr.on('data', (d) => (ffErr += d.toString()));

    // Use CDP Page.captureScreenshot (JPEG q=95) — 6-8x faster than PNG with crisp H.264 quality!
    const cdp = await page.context().newCDPSession(page);
    for (let f = 0; f < totalFrames; f++) {
      const t = f / fps;
      await page.evaluate((sec) => window.__GERAK_SEEK__(sec), t);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95 });
      const buf = Buffer.from(data, 'base64');
      if (!ff.stdin.write(buf)) {
        await new Promise((r) => ff.stdin.once('drain', r));
      }
    }
    ff.stdin.end();

    await new Promise((res, rej) => {
      ff.on('close', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg exited ${code}: ${ffErr.slice(-500)}`))));
    });

    // Clean up temporary audio mix files
    for (const suffix of ['', '.bgm.wav', '.sfx0.wav', '.sfx1.wav', '.sfx2.wav', '.sfx3.wav', '.sfx4.wav', '.sfx5.wav', '.sfx6.wav']) {
      rmSync(`${audioM4a}${suffix}`, { force: true });
    }

    const bytes = statSync(outMp4).size;
    console.log(JSON.stringify({ ok: true, mode: 'render', path: outMp4, width, height, fps, durationSec: duration, frames: totalFrames, bytes }));
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err?.stack || String(err));
  process.exit(1);
});
