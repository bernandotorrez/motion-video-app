#!/usr/bin/env node
/**
 * Transcript + subtitles from audio/timings.json (written by voice.mjs).
 *
 *   node transcript.mjs --timings ./audio/timings.json [--out-dir ./upload] [--title "Judul video"]
 *        [--max-chars 42]
 *
 * Writes:
 *   transcript.txt  readable narration, grouped by chapter with timestamps (blog post, description, pinned comment)
 *   captions.srt    timed subtitles from the real word timings (YouTube Studio → Subtitle → Upload file)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) args[a.slice(2)] = true;
    else {
      args[a.slice(2)] = next;
      i++;
    }
  }
  return args;
}

const clock = (sec) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
};

const srtTime = (sec) => {
  const ms = Math.max(0, Math.round(sec * 1000));
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
};

/**
 * Pairs each narration token (with its punctuation) to a time. TTS word lists usually match the
 * tokens one to one; when they don't (numbers read out as several words, dropped symbols), tokens
 * are spread proportionally over the scene's spoken words instead.
 */
function timedTokens(scene, words) {
  const tokens = String(scene.narration || '').split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  if (!words.length) {
    const start = scene.startSec;
    const span = Math.max(0.5, scene.audioDurationSec || scene.durationSec || tokens.length * 0.4);
    return tokens.map((text, i) => ({ text, start: start + (span * i) / tokens.length, end: start + (span * (i + 1)) / tokens.length }));
  }
  if (words.length === tokens.length) return tokens.map((text, i) => ({ text, start: words[i].start, end: words[i].end }));
  return tokens.map((text, i) => {
    const a = words[Math.min(words.length - 1, Math.floor((i * words.length) / tokens.length))];
    const b = words[Math.min(words.length - 1, Math.max(0, Math.ceil(((i + 1) * words.length) / tokens.length) - 1))];
    return { text, start: a.start, end: Math.max(a.end, b.end) };
  });
}

function buildCues(timings, maxChars) {
  const byScene = new Map();
  for (const w of timings.words || []) {
    if (!byScene.has(w.sceneId)) byScene.set(w.sceneId, []);
    byScene.get(w.sceneId).push(w);
  }
  const cues = [];
  for (const scene of timings.scenes || []) {
    let cur = [];
    const flush = () => {
      if (cur.length) cues.push({ start: cur[0].start, end: cur[cur.length - 1].end, text: cur.map((t) => t.text).join(' ') });
      cur = [];
    };
    for (const tok of timedTokens(scene, byScene.get(scene.id) || [])) {
      const len = cur.reduce((n, t) => n + t.text.length + 1, 0);
      if (cur.length && len + tok.text.length > maxChars) flush();
      cur.push(tok);
      const textLen = len + tok.text.length;
      if (/[.?!…]["')\]]?$/.test(tok.text) || (/[,;:—]$/.test(tok.text) && textLen >= maxChars * 0.5 && cur.length >= 3)) flush();
    }
    flush(); // a cue never spans two scenes, so it never outlives its picture
  }
  // Give short cues time to be read, without overlapping the next one.
  for (let i = 0; i < cues.length; i++) {
    const next = cues[i + 1];
    const want = Math.max(cues[i].end, cues[i].start + 0.9);
    cues[i].end = next ? Math.min(want, next.start - 0.02) : want;
    if (cues[i].end <= cues[i].start) cues[i].end = cues[i].start + 0.3;
  }
  return cues;
}

function buildTranscript(timings, title) {
  const scenes = timings.scenes || [];
  const lines = [];
  if (title) lines.push(title, '');
  const chapters = timings.chapters || [];
  if (chapters.length) {
    for (const ch of chapters) {
      const text = scenes.filter((s) => ch.sceneIds.includes(s.id)).map((s) => s.narration?.trim()).filter(Boolean).join(' ');
      if (!text) continue;
      lines.push(`[${clock(ch.startSec)}] ${ch.title}`, text, '');
    }
  } else {
    // Without chapters, a paragraph every ~4 scenes keeps it readable.
    for (let i = 0; i < scenes.length; i += 4) {
      const group = scenes.slice(i, i + 4);
      const text = group.map((s) => s.narration?.trim()).filter(Boolean).join(' ');
      if (text) lines.push(`[${clock(group[0].startSec)}] ${text}`, '');
    }
  }
  return `${lines.join('\n').trim()}\n`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const timingsPath = resolve(String(args.timings || './audio/timings.json'));
  if (!existsSync(timingsPath)) throw new Error(`timings.json tidak ditemukan: ${timingsPath}. Jalankan voice.mjs dulu.`);
  const timings = JSON.parse(readFileSync(timingsPath, 'utf8'));
  const outDir = resolve(String(args['out-dir'] || dirname(timingsPath)));
  mkdirSync(outDir, { recursive: true });
  const maxChars = Math.max(20, Number(args['max-chars'] || 42));
  const title = typeof args.title === 'string' ? args.title : '';

  const cues = buildCues(timings, maxChars);
  const srt = cues.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n');
  const srtPath = join(outDir, 'captions.srt');
  const txtPath = join(outDir, 'transcript.txt');
  writeFileSync(srtPath, srt);
  writeFileSync(txtPath, buildTranscript(timings, title));
  console.log(
    JSON.stringify({
      ok: true,
      transcript: txtPath,
      captions: srtPath,
      cues: cues.length,
      language: timings.language || null,
      words: (timings.words || []).length,
    }),
  );
}

try {
  main();
} catch (err) {
  console.error(JSON.stringify({ ok: false, error: err.message }));
  process.exit(1);
}
