#!/usr/bin/env node
/**
 * Transcript + subtitles from audio/timings.json (written by voice.mjs).
 *
 *   node transcript.mjs --timings ./audio/timings.json [--out-dir ./upload] [--title "Judul video"]
 *        [--max-chars 42] [--translation ./upload/translation.en.json[,./upload/translation.ms.json]]
 *
 * Writes:
 *   transcript.txt  readable narration, grouped by chapter with timestamps (blog post, description, pinned comment)
 *   captions.srt    timed subtitles from the real word timings (YouTube Studio → Subtitle → Upload file)
 *   transcript.<lang>.txt + captions.<lang>.srt (+ chapters.<lang>.txt when the video has chapters) for every --translation file:
 *     { "language": "en", "title": "…", "chapters": { "<chapter title>": "…" }, "scenes": { "<scene id>": "…" } }
 *     The agent writes the translation; each scene's subtitles are timed over that scene's spoken audio.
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

/** Translated text has no word timings of its own: spread it over the original speech, weighted by length. */
function spreadTokens(scene, words, text) {
  const tokens = String(text || '').split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const start = words.length ? words[0].start : scene.startSec;
  const end = words.length ? words[words.length - 1].end : scene.startSec + Math.max(0.5, scene.audioDurationSec || scene.durationSec || 1);
  const weights = tokens.map((t) => t.length + 1);
  const total = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  return tokens.map((t, i) => {
    const a = start + ((end - start) * acc) / total;
    acc += weights[i];
    return { text: t, start: a, end: start + ((end - start) * acc) / total };
  });
}

function buildCues(timings, maxChars, translation = null) {
  const byScene = new Map();
  for (const w of timings.words || []) {
    if (!byScene.has(w.sceneId)) byScene.set(w.sceneId, []);
    byScene.get(w.sceneId).push(w);
  }
  const cues = [];
  for (const scene of timings.scenes || []) {
    const words = byScene.get(scene.id) || [];
    const toks = translation ? spreadTokens(scene, words, translation.scenes[scene.id]) : timedTokens(scene, words);
    // Phrases end at sentence ends (and at commas once long enough); a cue never spans two scenes.
    const phrases = [];
    let cur = [];
    for (const tok of toks) {
      cur.push(tok);
      const len = cur.reduce((n, t) => n + t.text.length + 1, -1);
      if (/[.?!…]["')\]]?$/.test(tok.text) || (/[,;:—]$/.test(tok.text) && len >= maxChars * 0.5 && cur.length >= 3)) {
        phrases.push(cur);
        cur = [];
      }
    }
    if (cur.length) phrases.push(cur);
    for (const phrase of phrases) {
      // Split a long phrase into equal-length cues instead of greedily, so no cue is a lone "the day?".
      const len = phrase.reduce((n, t) => n + t.text.length + 1, -1);
      const parts = Math.max(1, Math.ceil(len / maxChars));
      let part = [];
      let acc = 0;
      let cut = 1;
      for (const tok of phrase) {
        part.push(tok);
        acc += tok.text.length + 1;
        if (cut < parts && acc >= (len * cut) / parts) {
          cues.push(part);
          part = [];
          cut++;
        }
      }
      if (part.length) cues.push(part);
    }
  }
  for (let i = 0; i < cues.length; i++) {
    const part = cues[i];
    cues[i] = { start: part[0].start, end: part[part.length - 1].end, text: part.map((t) => t.text).join(' ') };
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

function buildTranscript(timings, title, translation = null) {
  const scenes = (timings.scenes || []).map((s) => (translation ? { ...s, narration: translation.scenes[s.id] || '' } : s));
  const lines = [];
  if (title) lines.push(title, '');
  const chapters = timings.chapters || [];
  if (chapters.length) {
    for (const ch of chapters) {
      const text = scenes.filter((s) => ch.sceneIds.includes(s.id)).map((s) => s.narration?.trim()).filter(Boolean).join(' ');
      if (!text) continue;
      lines.push(`[${clock(ch.startSec)}] ${translation?.chapters?.[ch.title] || ch.title}`, text, '');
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

function loadTranslation(path, timings) {
  const tr = JSON.parse(readFileSync(path, 'utf8'));
  const lang = String(tr.language || '').trim().toLowerCase();
  if (!/^[a-z]{2,3}(-[a-z0-9]+)?$/.test(lang)) throw new Error(`${path}: isi "language" dengan kode bahasa, mis. "en".`);
  if (!tr.scenes || typeof tr.scenes !== 'object') throw new Error(`${path}: "scenes" harus berisi { "<scene id>": "terjemahan" }.`);
  const spoken = (timings.scenes || []).filter((s) => String(s.narration || '').trim());
  const missing = spoken.filter((s) => !String(tr.scenes[s.id] || '').trim()).map((s) => s.id);
  if (missing.length) throw new Error(`${path}: terjemahan belum ada untuk adegan ${missing.join(', ')}.`);
  const chapterTitles = (timings.chapters || []).map((c) => c.title);
  const warnings = [
    ...Object.keys(tr.scenes).filter((id) => !spoken.some((s) => s.id === id)).map((id) => `${lang}: adegan "${id}" tidak ada di timings.json (diabaikan).`),
    ...chapterTitles.filter((t) => !tr.chapters?.[t]).map((t) => `${lang}: judul bab "${t}" belum diterjemahkan.`),
  ];
  return { ...tr, language: lang, warnings };
}

const toSrt = (cues) => cues.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n');

function main() {
  const args = parseArgs(process.argv.slice(2));
  const timingsPath = resolve(String(args.timings || './audio/timings.json'));
  if (!existsSync(timingsPath)) throw new Error(`timings.json tidak ditemukan: ${timingsPath}. Jalankan voice.mjs dulu.`);
  const timings = JSON.parse(readFileSync(timingsPath, 'utf8'));
  const outDir = resolve(String(args['out-dir'] || dirname(timingsPath)));
  mkdirSync(outDir, { recursive: true });
  const maxChars = Math.max(20, Number(args['max-chars'] || 42));
  const title = typeof args.title === 'string' ? args.title : '';

  // Load every translation before writing anything, so a bad file leaves no half-updated set behind.
  const translations = (typeof args.translation === 'string' ? args.translation.split(',') : [])
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => loadTranslation(resolve(p), timings));

  const cues = buildCues(timings, maxChars);
  const srtPath = join(outDir, 'captions.srt');
  const txtPath = join(outDir, 'transcript.txt');
  writeFileSync(srtPath, toSrt(cues));
  writeFileSync(txtPath, buildTranscript(timings, title));

  const extra = translations.map((tr) => {
    const trCues = buildCues(timings, maxChars, tr);
    const out = { language: tr.language, captions: join(outDir, `captions.${tr.language}.srt`), transcript: join(outDir, `transcript.${tr.language}.txt`), cues: trCues.length };
    writeFileSync(out.captions, toSrt(trCues));
    writeFileSync(out.transcript, buildTranscript(timings, typeof tr.title === 'string' ? tr.title : '', tr));
    if ((timings.chapters || []).length) {
      // Same stamps as audio/chapters.txt, with translated names, for the translated YouTube description.
      out.chapters = join(outDir, `chapters.${tr.language}.txt`);
      const lines = timings.chapters.map((c, i) => `${i === 0 ? '00:00' : clock(c.startSec)} ${tr.chapters?.[c.title] || c.title}`);
      writeFileSync(out.chapters, `${lines.join('\n')}\n`);
    }
    return out;
  });
  const warnings = translations.flatMap((t) => t.warnings);
  console.log(
    JSON.stringify({
      ok: true,
      transcript: txtPath,
      captions: srtPath,
      cues: cues.length,
      language: timings.language || null,
      words: (timings.words || []).length,
      ...(extra.length ? { translations: extra } : {}),
      ...(warnings.length ? { warnings } : {}),
    }),
  );
}

try {
  main();
} catch (err) {
  console.error(JSON.stringify({ ok: false, error: err.message }));
  process.exit(1);
}
