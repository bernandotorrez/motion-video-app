#!/usr/bin/env node
/**
 * Gerak Motion Frame-Perfect Renderer & Visual QA Tool (render.mjs)
 *
 * Modes:
 *   1. Visual QA mode (--qa): captures 1 crisp PNG per scene (at mid-beat) so the AI
 *      can visually inspect typography, contrast, layout, and captions BEFORE rendering MP4!
 *      Long videos: --scenes "1-8" (or "3,5,9") checks one chapter at a time; contact sheets
 *      are paged grids (qa-sheet-1.png, qa-sheet-2.png, …) of at most 12 frames each.
 *   2. Full MP4 export: drives window.__GERAK_SEEK__(t) at exact 30fps, encodes the video in
 *      chunks of --chunk-sec (default 60s) and mixes Voiceover + Auto-Ducked Ambient BGM + SFX!
 *      Finished chunks are kept until the final MP4 exists, so re-running the same command after a
 *      crash resumes where it stopped (chunks are re-rendered when the HTML/JS changed).
 *
 * Usage:
 *   node render.mjs --html ./scene.html --qa ./qa --times "1.8,6.2,11.0,15.5"
 *   node render.mjs --html ./scene.html --qa ./qa --timings ./audio/timings.json --qa-multi --scenes 9-16
 *   node render.mjs --html ./scene.html --out ./output.mp4 --timings ./audio/timings.json --mood cinematic
 *   … --watermark "@NamaChannel" [--watermark-pos top-right|top-left|bottom-right|bottom-left] [--watermark-opacity 0.85]
 *      [--watermark-font "Family"]
 *      Burns a channel handle into every QA frame and video frame (the HTML itself stays clean), in the
 *      video's headline font unless --watermark-font is given.
 */
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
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

  // Build subtle transition whoosh SFX at each scene change (after scene 0) when enabled.
  // One whoosh file is split N ways: a 10-minute video has 60+ transitions, and one input per
  // transition used to mean 60+ temp files and ffmpeg inputs.
  const transitionTimes = enableSfx ? scenes.slice(1).map((s) => Math.max(0, Number(s.startSec) - 0.12)) : [];
  const sfxInputs = [];
  const sfxGraph = (inputIndex) => {
    if (!transitionTimes.length) return [];
    const n = transitionTimes.length;
    const split = n === 1 ? `[${inputIndex}:a]anull[w0]` : `[${inputIndex}:a]asplit=${n}${transitionTimes.map((_, i) => `[w${i}]`).join('')}`;
    return [split, ...transitionTimes.map((ts, i) => `[w${i}]adelay=${Math.round(ts * 1000)}|${Math.round(ts * 1000)}[sfx${i}]`)];
  };
  if (transitionTimes.length) {
    const sfxFile = `${outAudioPath}.sfx.wav`;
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
  }
  const sfxFilters = sfxGraph((voiceWav ? 1 : 0) + (enableBgm ? 1 : 0));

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
    const shiftedSfx = sfxGraph(1);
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

/** "1-8", "3,5,9-12" or empty (= all) → Set of 1-based scene numbers. */
function parseSceneSelection(spec, count) {
  const all = new Set(Array.from({ length: count }, (_, i) => i + 1));
  if (!spec || spec === true) return all;
  const picked = new Set();
  for (const part of String(spec).split(',')) {
    const [a, b] = part.split('-').map((n) => Number(n.trim()));
    if (!Number.isFinite(a)) continue;
    const hi = Number.isFinite(b) ? b : a;
    for (let n = Math.min(a, hi); n <= Math.max(a, hi); n++) if (all.has(n)) picked.add(n);
  }
  return picked;
}

/** Paged grid contact sheets (max 12 frames each) so 60-scene videos stay readable. */
function buildContactSheets(files, qaDir, width, height) {
  const scale = 480 / Math.max(width, height);
  const tileW = Math.round((width * scale) / 2) * 2;
  const tileH = Math.round((height * scale) / 2) * 2;
  const cols = width >= height ? 3 : 4;
  const perSheet = 12;
  const pages = Math.ceil(files.length / perSheet);
  const out = [];
  for (let p = 0; p < pages; p++) {
    const batch = files.slice(p * perSheet, (p + 1) * perSheet);
    const sheetPath = join(qaDir, pages === 1 ? 'qa-sheet.png' : `qa-sheet-${p + 1}.png`);
    const inputs = batch.flatMap((f) => ['-i', f.path]);
    const scaled = batch.map((_, i) => `[${i}:v]scale=${tileW}:${tileH}[v${i}]`).join(';');
    const graph =
      batch.length === 1
        ? `${scaled};[v0]null[out]`
        : `${scaled};${batch.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${batch.length}:layout=${batch
            .map((_, i) => `${(i % cols) * tileW}_${Math.floor(i / cols) * tileH}`)
            .join('|')}:fill=black[out]`;
    execFileSync('ffmpeg', ['-y', ...inputs, '-filter_complex', graph, '-map', '[out]', '-frames:v', '1', sheetPath], { stdio: 'ignore' });
    out.push(sheetPath);
  }
  return out;
}

/** Changes whenever the page or its scripts/styles change, so stale chunks are never reused. */
function sourceSignature(rootDir, settings) {
  const h = createHash('sha1').update(JSON.stringify(settings));
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name.endsWith('.parts') || entry.name === 'qa') continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (['.html', '.js', '.css', '.json', '.svg'].includes(extname(entry.name))) {
        const st = statSync(full);
        h.update(`${full}:${st.size}:${st.mtimeMs}`);
      }
    }
  };
  walk(rootDir);
  return h.digest('hex');
}

const WATERMARK_POSITIONS = new Set(['top-right', 'top-left', 'bottom-right', 'bottom-left']);

function watermarkOptions(args) {
  const text = typeof args.watermark === 'string' ? args.watermark.trim() : '';
  if (!text) return null;
  const pos = String(args['watermark-pos'] || 'top-right');
  if (!WATERMARK_POSITIONS.has(pos)) throw new Error(`--watermark-pos harus salah satu dari: ${[...WATERMARK_POSITIONS].join(', ')}`);
  const opacity = Math.min(1, Math.max(0.3, Number(args['watermark-opacity'] || 0.85)));
  const font = typeof args['watermark-font'] === 'string' ? args['watermark-font'].trim() : '';
  return { text, pos, opacity, font };
}

/** A static overlay injected after load, so it is identical in every frame and never animates. */
async function applyWatermark(page, wm, width, height) {
  if (!wm) return null;
  return page.evaluate(
    ({ text, pos, opacity, font, width, height }) => {
      document.getElementById('gerak-watermark')?.remove();
      // The headline font: every preset styles headlines and captions with the same display family.
      const headline = () => {
        const rootVar = getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim();
        if (rootVar) return { family: rootVar, weight: 800 };
        const textOf = (el) => el && (el.textContent || '').trim();
        const pick = (el) => el && { family: getComputedStyle(el).fontFamily, weight: Number(getComputedStyle(el).fontWeight) || 700 };
        // Captions first: the font lock puts them in the headline family, and they exist on every narrated page.
        const captions = document.getElementById('gerak-captions');
        if (captions) return pick(captions);
        const named = Array.from(document.querySelectorAll('h1, h2, .headline, .title, [class*="headline"], [class*="title"]')).find(textOf);
        if (named) return pick(named);
        let biggest = null;
        let size = 0;
        for (const el of document.body.querySelectorAll('*')) {
          if (!Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
          const fs = parseFloat(getComputedStyle(el).fontSize) || 0;
          if (fs > size) {
            size = fs;
            biggest = el;
          }
        }
        return pick(biggest) || pick(document.body);
      };
      const head = font ? { family: font, weight: 800 } : headline();
      const portrait = height > width;
      const unit = Math.min(width, height);
      // Shorts/Reels/TikTok draw their own buttons along the top and right edges of 9:16 video.
      const edgeY = Math.round(height * (portrait ? 0.075 : 0.045));
      const edgeX = Math.round(width * (portrait ? 0.06 : 0.03));
      const el = document.createElement('div');
      el.id = 'gerak-watermark';
      el.textContent = text;
      const [v, h] = pos.split('-');
      Object.assign(el.style, {
        position: 'fixed',
        [v]: `${edgeY}px`,
        [h]: `${edgeX}px`,
        zIndex: '2147483647',
        pointerEvents: 'none',
        fontFamily: `${head.family}, system-ui, sans-serif`,
        fontWeight: String(Math.max(700, head.weight)),
        fontSize: `${Math.round(unit * (portrait ? 0.03 : 0.026))}px`,
        letterSpacing: '0.01em',
        lineHeight: '1',
        color: '#fff',
        opacity: String(opacity),
        padding: `${Math.round(unit * 0.008)}px ${Math.round(unit * 0.014)}px`,
        borderRadius: '999px',
        background: 'rgba(0, 0, 0, 0.32)',
        textShadow: '0 1px 2px rgba(0, 0, 0, 0.55)',
        whiteSpace: 'nowrap',
      });
      document.body.appendChild(el);
      return head.family;
    },
    { ...wm, width, height },
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const watermark = watermarkOptions(args);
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
    let page = await browser.newPage({ viewport: { width: initW, height: initH }, deviceScaleFactor: 1 });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => window.__GERAK_READY__);

    const meta = await page.evaluate(() => window.__GERAK_META__ || {});
    const width = Number(args.width || meta.width || 1080);
    const height = Number(args.height || meta.height || 1920);
    const fps = Number(args.fps || meta.fps || 30);
    const duration = Number(args.duration || meta.duration || 16);

    if (width !== initW || height !== initH) {
      // Resizing a portrait page to landscape made headless Chrome capture 1920x993 frames, which
      // libx264 rejects (odd height). A fresh page at the final size captures exact frames.
      await page.close();
      page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.evaluate(() => window.__GERAK_READY__);
    }

    // Wait 1 extra paint for webfonts to settle sharply
    await page.evaluate(async () => {
      if (document.fonts) await document.fonts.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    const watermarkFont = await applyWatermark(page, watermark, width, height);
    // A missing webfont falls back silently; make sure the headline font itself is what gets drawn.
    if (watermarkFont) await page.evaluate(() => document.fonts.ready);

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
        const allScenes = tm.scenes || [];
        const wanted = parseSceneSelection(args.scenes, allScenes.length);
        allScenes.forEach((s, idx) => {
          if (!wanted.has(idx + 1)) return;
          if (multi) {
            shots.push({ scene: idx + 1, id: s.id, beat: 'early', name: `qa-scene-${idx + 1}a.png`, t: Number((s.startSec + s.durationSec * 0.28).toFixed(2)) });
            shots.push({ scene: idx + 1, id: s.id, beat: 'late', name: `qa-scene-${idx + 1}b.png`, t: Number((s.startSec + s.durationSec * 0.78).toFixed(2)) });
          } else {
            shots.push({ scene: idx + 1, id: s.id, name: `qa-scene-${idx + 1}.png`, t: Number((s.startSec + s.durationSec * 0.52).toFixed(2)) });
          }
        });
      } else {
        shots = [0.15, 0.38, 0.62, 0.85].map((r, idx) => ({ scene: idx + 1, name: `qa-scene-${idx + 1}.png`, t: Number((duration * r).toFixed(2)) }));
      }

      const files = [];
      for (const sh of shots) {
        await page.evaluate((sec) => window.__GERAK_SEEK__(sec), sh.t);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const outPng = join(qaDir, sh.name);
        await page.screenshot({ path: outPng, type: 'png' });
        files.push({ scene: sh.scene, ...(sh.id ? { id: sh.id } : {}), ...(sh.beat ? { beat: sh.beat } : {}), timeSec: sh.t, path: outPng });
      }

      const sheetPaths = wantSheet && files.length >= 2 ? buildContactSheets(files, qaDir, width, height) : [];
      console.log(
        JSON.stringify(
          { ok: true, mode: 'qa', width, height, duration, ...(watermarkFont ? { watermarkFont } : {}), ...(sheetPaths.length ? { sheetPath: sheetPaths[0], sheetPaths } : {}), files },
          null,
          2,
        ),
      );
      return;
    }

    // MODE 2: Full Frame-Perfect HD MP4 Render (chunked + resumable)
    const outMp4 = resolve(args.out || './output.mp4');
    mkdirSync(dirname(outMp4), { recursive: true });

    const totalFrames = Math.max(1, Math.ceil(duration * fps));
    const chunkFrames = Math.max(fps * 5, Math.round(Number(args['chunk-sec'] || 60) * fps));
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

    const partsDir = `${outMp4}.parts`;
    mkdirSync(partsDir, { recursive: true });
    const signature = sourceSignature(dirname(htmlPath), { width, height, fps, duration, chunkFrames, watermark });
    const cdp = await page.context().newCDPSession(page);
    const startedAt = Date.now();
    let framesDone = 0;
    let framesRendered = 0;
    let lastLog = 0;
    const partFiles = [];

    for (let start = 0, idx = 0; start < totalFrames; start += chunkFrames, idx++) {
      const end = Math.min(totalFrames, start + chunkFrames);
      const partPath = join(partsDir, `part-${String(idx).padStart(3, '0')}.mp4`);
      const markerPath = `${partPath}.json`;
      partFiles.push(partPath);
      if (existsSync(partPath) && existsSync(markerPath) && readFileSync(markerPath, 'utf8').trim() === signature) {
        framesDone += end - start;
        continue;
      }

      const tmpPath = `${partPath}.tmp.mp4`;
      const ff = spawn(
        'ffmpeg',
        ['-y', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-r', String(fps), '-i', 'pipe:0', '-vf', `scale=${width}:${height}`, '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(fps), tmpPath],
        { stdio: ['pipe', 'ignore', 'pipe'] },
      );
      let ffErr = '';
      let ffExited = false;
      ff.stderr.on('data', (d) => (ffErr = (ffErr + d.toString()).slice(-4000)));
      ff.stdin.on('error', () => {}); // EPIPE after an ffmpeg failure is reported through `closed`
      const closed = new Promise((res, rej) => {
        ff.on('close', (code) => {
          ffExited = true;
          if (code === 0) res();
          else rej(new Error(`ffmpeg exited ${code}: ${ffErr.slice(-800)}`));
        });
      });
      closed.catch(() => {});

      // CDP Page.captureScreenshot (JPEG q=95) is 6-8x faster than PNG with crisp H.264 quality.
      for (let f = start; f < end && !ffExited; f++) {
        await page.evaluate((sec) => window.__GERAK_SEEK__(sec), f / fps);
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95 });
        if (!ff.stdin.write(Buffer.from(data, 'base64'))) {
          await new Promise((r) => {
            ff.stdin.once('drain', r);
            ff.once('close', r);
          });
        }
        framesDone++;
        framesRendered++;
        const now = Date.now();
        if (now - lastLog > 10_000 || framesDone === totalFrames) {
          lastLog = now;
          const rate = framesRendered / Math.max(0.001, (now - startedAt) / 1000);
          const etaMin = (totalFrames - framesDone) / Math.max(0.001, rate) / 60;
          console.error(`[render] ${framesDone}/${totalFrames} frame (${((framesDone / totalFrames) * 100).toFixed(1)}%) · ${rate.toFixed(1)} fps · sisa ±${etaMin.toFixed(1)} menit`);
        }
      }
      ff.stdin.end();
      await closed;
      renameSync(tmpPath, partPath);
      writeFileSync(markerPath, signature);
    }

    // Stitch chunks (stream copy, no re-encode) and lay the master audio under them.
    const listFile = join(partsDir, 'concat.txt');
    writeFileSync(listFile, partFiles.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        listFile,
        ...(builtAudio ? ['-i', builtAudio] : []),
        '-map',
        '0:v',
        // apad + -shortest ends exactly on the last video frame instead of clipping it to the audio length.
        ...(builtAudio ? ['-map', '1:a', '-af', 'apad', '-c:a', 'aac', '-b:a', '192k', '-shortest'] : []),
        '-c:v',
        'copy',
        '-movflags',
        '+faststart',
        outMp4,
      ],
      { stdio: 'ignore' },
    );

    for (const suffix of ['', '.bgm.wav', '.sfx.wav']) {
      rmSync(`${audioM4a}${suffix}`, { force: true });
    }
    if (!args['keep-parts']) rmSync(partsDir, { recursive: true, force: true });

    const bytes = statSync(outMp4).size;
    console.log(
      JSON.stringify({
        ok: true,
        mode: 'render',
        path: outMp4,
        ...(watermarkFont ? { watermarkFont } : {}),
        width,
        height,
        fps,
        durationSec: duration,
        frames: totalFrames,
        chunks: partFiles.length,
        resumedFrames: totalFrames - framesRendered,
        renderMinutes: Number(((Date.now() - startedAt) / 60000).toFixed(1)),
        bytes,
      }),
    );
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err?.stack || String(err));
  process.exit(1);
});
