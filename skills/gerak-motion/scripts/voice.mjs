#!/usr/bin/env node
/**
 * Gerak Motion Voiceover Generator (voice.mjs)
 *
 * Triple-engine TTS (zero desktop app required):
 *  1. FREE Built-in Neural TTS (msedge-tts) — ZERO API key, studio-grade Indonesian
 *     & multilingual neural voices (id-ID-ArdiNeural, id-ID-GadisNeural, etc.)
 *     with real WordBoundary timestamps! (Default when no paid key is set.)
 *  2. Google Gemini TTS (gemini-2.5-flash-preview-tts) — Google AI Studio free tier
 *     (set GEMINI_API_KEY env or save via setup-elevenlabs.mjs --gemini-key).
 *  3. ElevenLabs (if ELEVENLABS_API_KEY env or ~/.gerak-motion/config.json is set)
 *     → uses /v1/text-to-speech/:voiceId/with-timestamps for exact word alignment!
 *     Checks remaining credits BEFORE generating and stops early if the script would not fit.
 *
 * Long videos (1–10 min): every scene clip is cached by a hash of its text + voice + model + speed,
 * so re-running after editing 1 scene only re-generates that scene (no wasted ElevenLabs credits).
 * Scenes may carry "chapter" (→ timings.chapters + YouTube-ready chapters.txt), "template",
 * "visual" and a per-scene "voice" override (dialogue / dubbing).
 *
 * Usage:
 *   node voice.mjs --script script.json --out ./build/audio
 *
 * script.json format:
 *   {
 *     "language": "id",
 *     "voice": "auto",            // optional: Edge voice, Gemini voice (Kore/Orus/Puck), or ElevenLabs voiceId
 *     "provider": "auto",         // "auto" | "edge" | "gemini" | "elevenlabs"
 *     "model": "kualitas",        // ElevenLabs only: "kualitas" | "hemat" | any model id
 *     "speed": 1.0,               // 0.8 .. 1.25 (ElevenLabs clamps to 0.7 .. 1.2)
 *     "scenes": [
 *       { "id": "s1", "chapter": "Bab 1 — Awal Mula", "narration": "...", "padSec": 0.45 }
 *     ]
 *   }
 *
 * Flags: --provider, --voice, --model, --force (ignore credit check), --no-cache
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { creditPerChar, getSubscription, readConfig, resolveModelId, synthesize as synthElevenLabs } from './elevenlabs.mjs';

const EDGE_DEFAULT_VOICES = {
  id: 'id-ID-ArdiNeural',
  'id-male': 'id-ID-ArdiNeural',
  'id-female': 'id-ID-GadisNeural',
  en: 'en-US-AndrewMultilingualNeural',
  'en-male': 'en-US-AndrewMultilingualNeural',
  'en-female': 'en-US-AvaMultilingualNeural',
};

const GEMINI_DEFAULT_VOICE = 'Orus'; // Authoritative warm narrator (alternatives: Kore, Puck, Aoede)

function wrapPcmAsWav(pcm, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function synthGemini({ text, voiceName, apiKey, speed, modelId }) {
  const model = modelId || 'gemini-2.5-flash-preview-tts';
  const paceHint = speed >= 1.12 ? 'Speak slightly faster and energetic: ' : speed <= 0.88 ? 'Speak slightly slower and calm: ' : '';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `${paceHint}${text}` }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voiceName || GEMINI_DEFAULT_VOICE },
          },
        },
      },
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Gemini TTS HTTP ${res.status}: ${body.slice(0, 240)}`);
  }
  const json = await res.json();
  const inline = json?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!inline?.data) throw new Error('Gemini TTS returned no audio data');
  const raw = Buffer.from(inline.data, 'base64');
  const mime = String(inline.mimeType || 'audio/L16;rate=24000');
  const rateMatch = /rate=(\d+)/i.exec(mime);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
  const audio = mime.includes('wav') ? raw : wrapPcmAsWav(raw, sampleRate);
  return { audio, ext: 'wav', words: [] };
}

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

function probeDurationSec(filePath) {
  try {
    const out = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
      { encoding: 'utf8' },
    ).trim();
    const n = Number(out);
    if (Number.isFinite(n) && n > 0) return n;
  } catch {
    // fallback handled below
  }
  return 0;
}

function proportionalWords(text, durationSec) {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length || durationSec <= 0) return [];
  const weights = tokens.map((w) => {
    const syl = Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) || []).length);
    const pause = /[.!?]$/.test(w) ? 1.4 : /[,;:]$/.test(w) ? 0.6 : 0;
    return syl + pause;
  });
  const total = weights.reduce((a, b) => a + b, 0) || tokens.length;
  let cur = 0;
  return tokens.map((word, idx) => {
    const span = (weights[idx] / total) * durationSec;
    const start = Number(cur.toFixed(3));
    cur += span;
    return { word, start, end: Number(cur.toFixed(3)) };
  });
}

async function synthEdgeNeural({ text, voiceName, speed }) {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, {
    wordBoundaryEnabled: true,
  });
  const ratePct = Math.round(((speed || 1) - 1) * 100);
  const rate = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;
  const { audioStream, metadataStream } = tts.toStream(text, { rate });
  const chunks = [];
  const words = [];

  audioStream.on('data', (d) => chunks.push(d));
  if (metadataStream) {
    metadataStream.on('data', (d) => {
      try {
        const parsed = JSON.parse(d.toString());
        for (const item of parsed.Metadata || []) {
          if (item.Type === 'WordBoundary' && item.Data?.text?.Text) {
            const start = item.Data.Offset / 10_000_000;
            const end = (item.Data.Offset + item.Data.Duration) / 10_000_000;
            words.push({
              word: item.Data.text.Text,
              start: Number(start.toFixed(3)),
              end: Number(Math.max(start + 0.04, end).toFixed(3)),
            });
          }
        }
      } catch {
        // ignore partial metadata packet
      }
    });
  }

  await new Promise((resolveDone, rejectDone) => {
    const timer = setTimeout(() => rejectDone(new Error('Edge Neural TTS timed out (25s)')), 25_000);
    audioStream.on('end', () => {
      clearTimeout(timer);
      resolveDone();
    });
    audioStream.on('error', (err) => {
      clearTimeout(timer);
      rejectDone(err);
    });
  });
  try {
    tts.close();
  } catch {
    // ignore close errors
  }

  const audio = Buffer.concat(chunks);
  if (audio.length < 256) throw new Error('Edge Neural TTS returned empty audio');
  return { audio, words };
}

function isRetryable(err) {
  if (typeof err?.retryable === 'boolean') return err.retryable;
  const status = Number(/HTTP (\d{3})/.exec(String(err?.message))?.[1] || 0);
  return status === 0 || status === 429 || status >= 500;
}

// Long scripts make 30–60 calls; one network hiccup must not throw away the whole run.
async function withRetry(label, fn, attempts = 3) {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i >= attempts || !isRetryable(err)) throw err;
      const waitMs = 1500 * 2 ** (i - 1);
      console.error(`[voice] ${label} gagal (${err.message.slice(0, 120)}), coba lagi ${i}/${attempts - 1} dalam ${waitMs / 1000}s…`);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
}

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${String(m).padStart(2, '0')}:${r}`;
}

function buildChapters(scenes) {
  const chapters = [];
  for (const sc of scenes) {
    if (!sc.chapter) continue;
    const last = chapters[chapters.length - 1];
    if (last && last.title === sc.chapter) {
      last.endSec = sc.endSec;
      last.sceneIds.push(sc.id);
    } else {
      chapters.push({ title: sc.chapter, startSec: sc.startSec, endSec: sc.endSec, sceneIds: [sc.id] });
    }
  }
  return chapters;
}

const GEMINI_VOICES = new Set(['Orus', 'Kore', 'Puck', 'Charon', 'Aoede', 'Fenrir', 'Leda', 'Zephyr']);
const isEdgeVoice = (v) => /^[a-z]{2,3}-[A-Z]{2}-\w+Neural$/.test(v);

// A script written for the free voice keeps "voice": "id-ID-ArdiNeural"; switching it to ElevenLabs
// must not send that name to ElevenLabs as a voice id.
function voiceFitsProvider(voice, provider) {
  if (provider === 'edge') return isEdgeVoice(voice);
  if (provider === 'gemini') return GEMINI_VOICES.has(voice);
  return !isEdgeVoice(voice) && !GEMINI_VOICES.has(voice);
}

function pickProvider(requested, keys) {
  if (['elevenlabs', 'gemini', 'edge'].includes(requested)) return requested;
  if (keys.eleven) return 'elevenlabs';
  if (keys.gemini) return 'gemini';
  return 'edge';
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.script || !args.out) {
    console.error('Usage: node voice.mjs --script <script.json> --out <outDir> [--provider edge|gemini|elevenlabs] [--voice ID] [--model kualitas|hemat] [--force] [--no-cache]');
    process.exit(1);
  }

  const script = JSON.parse(readFileSync(resolve(args.script), 'utf8'));
  const outDir = resolve(args.out);
  mkdirSync(outDir, { recursive: true });

  const cfg = readConfig();
  const elevenKey = process.env.ELEVENLABS_API_KEY || cfg.elevenlabsApiKey || '';
  const geminiKey = process.env.GEMINI_API_KEY || cfg.geminiApiKey || '';
  const provider = pickProvider(args.provider || script.provider || 'auto', { eleven: elevenKey, gemini: geminiKey });

  if (provider === 'elevenlabs' && !elevenKey) {
    console.error('ElevenLabs belum tersambung. Jalankan: node setup-elevenlabs.mjs --key YOUR_KEY (atau pakai provider "edge" yang gratis).');
    process.exit(1);
  }
  if (provider === 'gemini' && !geminiKey) {
    console.error('GEMINI_API_KEY belum diset. Jalankan setup-elevenlabs.mjs --gemini-key YOUR_KEY atau gunakan provider "auto"/"edge".');
    process.exit(1);
  }

  const lang = (script.language || 'id').toLowerCase();
  const speed = Number(script.speed || 1.0);
  const elevenModel = resolveModelId(args.model || script.model || cfg.elevenlabsModelId);
  const explicitVoice = [args.voice, script.voice].find((v) => v && v !== 'auto' && voiceFitsProvider(v, provider));
  if (script.voice && script.voice !== 'auto' && !voiceFitsProvider(script.voice, provider)) {
    console.error(`[voice] "${script.voice}" bukan suara ${provider}; memakai suara ${provider} yang tersimpan.`);
  }
  const voiceChoice =
    explicitVoice ||
    (provider === 'elevenlabs'
      ? cfg.elevenlabsVoiceId
      : provider === 'gemini'
        ? cfg.geminiVoiceId || GEMINI_DEFAULT_VOICE
        : EDGE_DEFAULT_VOICES[lang] || EDGE_DEFAULT_VOICES[lang.slice(0, 2)] || EDGE_DEFAULT_VOICES.id);

  if (provider === 'elevenlabs' && !voiceChoice) {
    console.error('Belum ada suara ElevenLabs yang dipilih. Jalankan: node setup-elevenlabs.mjs --list-voices lalu --set-voice <VOICE_ID>.');
    process.exit(1);
  }

  const scenes = (script.scenes || []).map((sc, i) => ({
    ...sc,
    id: sc.id || `scene-${i + 1}`,
    text: String(sc.narration ?? sc.text ?? '').trim(),
  }));
  const useCache = !args['no-cache'];
  const clipExt = provider === 'gemini' ? 'wav' : 'mp3';
  const providerModel = provider === 'elevenlabs' ? elevenModel : provider === 'gemini' ? cfg.geminiModelId || 'default' : 'edge';
  const hashOf = (sc) =>
    createHash('sha1')
      .update(JSON.stringify([provider, providerModel, sc.voice || voiceChoice, speed, sc.text]))
      .digest('hex')
      .slice(0, 16);
  const cachedMeta = (sc) => {
    const metaPath = join(outDir, `vo-${sc.id}.json`);
    const clipPath = join(outDir, `vo-${sc.id}.${clipExt}`);
    if (!useCache || !existsSync(metaPath) || !existsSync(clipPath)) return null;
    try {
      const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
      return meta.hash === hashOf(sc) ? meta : null;
    } catch {
      return null;
    }
  };

  // Credit preflight: a 10-minute script is ~8,000 characters, which can exceed a free/starter plan.
  if (provider === 'elevenlabs') {
    const pendingChars = scenes.filter((sc) => sc.text && !cachedMeta(sc)).reduce((n, sc) => n + sc.text.length, 0);
    const estimate = Math.ceil(pendingChars * creditPerChar(elevenModel));
    try {
      const sub = await getSubscription(elevenKey);
      console.error(`[voice] ElevenLabs: perlu ±${estimate} kredit, sisa ${sub.remaining} (paket ${sub.tier}${sub.resetsAt ? `, reset ${sub.resetsAt}` : ''}).`);
      if (estimate > sub.remaining && !args.force) {
        console.error(
          JSON.stringify({
            ok: false,
            reason: 'insufficient_credits',
            neededCredits: estimate,
            remainingCredits: sub.remaining,
            resetsAt: sub.resetsAt,
            hint: 'Pilih model "hemat" (--model hemat), persingkat naskah, isi ulang kredit, atau pakai suara gratis (--provider edge). Tambahkan --force untuk tetap mencoba.',
          }),
        );
        process.exit(2);
      }
    } catch (err) {
      // Keys created with restricted scopes may not read the subscription; generation can still work.
      console.error(`[voice] Tidak bisa membaca sisa kredit (${err.message.slice(0, 100)}). Lanjut tanpa pengecekan.`);
    }
  }

  const sceneManifest = [];
  const allWords = [];
  const concatEntries = [];
  let cursorSec = 0;
  let generated = 0;
  let reused = 0;

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const { id, text } = sc;
    const padSec = Number(sc.padSec ?? 0.45);
    const clipPath = join(outDir, `vo-${id}.${clipExt}`);
    const paddedPath = join(outDir, `vo-${id}-padded.wav`);
    const passthrough = Object.fromEntries(['chapter', 'template', 'visual', 'title'].filter((k) => sc[k] !== undefined).map((k) => [k, sc[k]]));

    if (!text) {
      const dur = Number(sc.durationSec || 3.5);
      execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', dur.toFixed(3), paddedPath], { stdio: 'ignore' });
      concatEntries.push(paddedPath);
      sceneManifest.push({ id, ...passthrough, startSec: Number(cursorSec.toFixed(3)), endSec: Number((cursorSec + dur).toFixed(3)), durationSec: dur, audioDurationSec: 0, narration: '' });
      cursorSec += dur;
      continue;
    }

    const sceneVoice = sc.voice || voiceChoice;
    let words;
    const cached = cachedMeta(sc);
    if (cached) {
      words = cached.words || [];
      reused++;
    } else {
      console.error(`[voice] ${i + 1}/${scenes.length} ${id} (${provider})…`);
      const synth = await withRetry(id, () => {
        if (provider === 'elevenlabs') {
          return synthElevenLabs({
            text,
            voiceId: sceneVoice,
            apiKey: elevenKey,
            speed,
            modelId: elevenModel,
            language: lang.slice(0, 2),
            // Neighbouring lines keep intonation continuous across scene cuts in long narration.
            previousText: scenes[i - 1]?.text || undefined,
            nextText: scenes[i + 1]?.text || undefined,
            voiceSettings: script.voiceSettings,
          });
        }
        if (provider === 'gemini') {
          return synthGemini({ text, voiceName: sceneVoice, apiKey: geminiKey, speed, modelId: cfg.geminiModelId });
        }
        return synthEdgeNeural({ text, voiceName: sceneVoice, speed });
      });
      writeFileSync(clipPath, synth.audio);
      words = synth.words || [];
      writeFileSync(join(outDir, `vo-${id}.json`), `${JSON.stringify({ hash: hashOf(sc), words })}\n`);
      generated++;
    }

    const audioDur = probeDurationSec(clipPath) || Math.max(1.5, text.split(/\s+/).length * 0.42);
    const sceneDur = Math.max(Number(sc.minDurationSec || 2.4), audioDur + padSec);
    const leadSilence = Number(sc.leadSec ?? 0.15);
    const totalSceneDur = Number((sceneDur + leadSilence).toFixed(3));

    // Normalize to 44.1kHz stereo WAV with gentle voice presence EQ + lead/tail padding
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-i',
        clipPath,
        '-af',
        `adelay=${Math.round(leadSilence * 1000)}|${Math.round(leadSilence * 1000)},apad=whole_dur=${totalSceneDur},highpass=f=75,loudnorm=I=-16:TP=-1.5:LRA=11`,
        '-ar',
        '44100',
        '-ac',
        '2',
        paddedPath,
      ],
      { stdio: 'ignore' },
    );
    concatEntries.push(paddedPath);

    const localWords = words.length ? words : proportionalWords(text, audioDur);
    for (const w of localWords) {
      allWords.push({
        sceneId: id,
        word: w.word,
        start: Number((cursorSec + leadSilence + w.start).toFixed(3)),
        end: Number((cursorSec + leadSilence + w.end).toFixed(3)),
      });
    }

    sceneManifest.push({
      id,
      ...passthrough,
      ...(sc.voice ? { voice: sc.voice } : {}),
      startSec: Number(cursorSec.toFixed(3)),
      endSec: Number((cursorSec + totalSceneDur).toFixed(3)),
      durationSec: totalSceneDur,
      audioDurationSec: Number(audioDur.toFixed(3)),
      narration: text,
      clipPath,
    });
    cursorSec += totalSceneDur;
  }

  // Merge all scene voice tracks into one seamless master voiceover WAV + MP3
  const listFile = join(outDir, 'concat.txt');
  writeFileSync(listFile, concatEntries.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
  const masterWav = join(outDir, 'voiceover.wav');
  const masterMp3 = join(outDir, 'voiceover.mp3');
  execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c:a', 'pcm_s16le', masterWav], { stdio: 'ignore' });
  execFileSync('ffmpeg', ['-y', '-i', masterWav, '-c:a', 'libmp3lame', '-b:a', '192k', masterMp3], { stdio: 'ignore' });

  const totalDurationSec = Number(cursorSec.toFixed(3));
  const targetDurationSec = script.targetDurationSec ? Number(script.targetDurationSec) : null;
  const durationDeltaSec = targetDurationSec ? Number((totalDurationSec - targetDurationSec).toFixed(2)) : null;
  const withinTarget = targetDurationSec ? Math.abs(totalDurationSec - targetDurationSec) / targetDurationSec <= 0.15 : true;
  const durationNote =
    targetDurationSec && !withinTarget
      ? `Actual narration duration (${totalDurationSec}s) differs from targetDurationSec (${targetDurationSec}s) by ${durationDeltaSec > 0 ? '+' : ''}${durationDeltaSec}s. ${durationDeltaSec > 0 ? 'Shorten narration (~2.1 words/sec ID, ~2.5 words/sec EN) or increase speed slightly (up to 1.12).' : 'Add a bit more narration detail or lower speed slightly.'}`
      : null;
  const warning =
    sceneManifest.length > 0 && allWords.length === 0
      ? "All scenes had empty narration; check script.json uses the 'narration' field."
      : null;

  const chapters = buildChapters(sceneManifest);
  let chaptersTxt = null;
  if (chapters.length) {
    // YouTube only turns this into chapters when the first stamp is 00:00.
    chaptersTxt = join(outDir, 'chapters.txt');
    writeFileSync(chaptersTxt, `${chapters.map((c, idx) => `${idx === 0 ? '00:00' : fmtClock(c.startSec)} ${c.title}`).join('\n')}\n`);
  }

  const manifest = {
    provider,
    voice: voiceChoice,
    ...(provider === 'elevenlabs' ? { model: elevenModel } : {}),
    language: lang,
    totalDurationSec,
    ...(targetDurationSec ? { targetDurationSec, durationDeltaSec, withinTarget } : {}),
    voiceoverWav: masterWav,
    voiceoverMp3: masterMp3,
    ...(chapters.length ? { chapters } : {}),
    scenes: sceneManifest,
    words: allWords,
  };
  const timingsPath = join(outDir, 'timings.json');
  writeFileSync(timingsPath, `${JSON.stringify(manifest, null, 2)}\n`);
  // file:// pages cannot fetch() JSON, so a script-tag twin lets long-form pages load timings without inlining them.
  writeFileSync(join(outDir, 'timings.js'), `window.TIMINGS = ${JSON.stringify(manifest)};\n`);
  console.log(
    JSON.stringify({
      ok: true,
      provider,
      voice: voiceChoice,
      ...(provider === 'elevenlabs' ? { model: elevenModel } : {}),
      totalDurationSec,
      totalDuration: fmtClock(totalDurationSec),
      ...(targetDurationSec ? { targetDurationSec, durationDeltaSec, withinTarget, ...(durationNote ? { durationNote } : {}) } : {}),
      ...(warning ? { warning } : {}),
      scenes: sceneManifest.length,
      generatedClips: generated,
      reusedClips: reused,
      ...(chapters.length ? { chapters: chapters.length, chaptersTxt } : {}),
      words: allWords.length,
      timingsPath,
      voiceoverMp3: masterMp3,
    }),
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err?.stack || String(err));
  process.exit(1);
});
