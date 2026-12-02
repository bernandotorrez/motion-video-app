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
 *
 * Usage:
 *   node voice.mjs --script script.json --out ./build/audio
 *
 * script.json format:
 *   {
 *     "language": "id",
 *     "voice": "auto",            // optional: Edge voice, Gemini voice (Kore/Orus/Puck), or ElevenLabs voiceId
 *     "provider": "auto",         // "auto" | "edge" | "gemini" | "elevenlabs"
 *     "speed": 1.0,               // 0.8 .. 1.25
 *     "scenes": [
 *       { "id": "s1", "narration": "...", "padSec": 0.45 }
 *     ]
 *   }
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const CONFIG_PATH = join(homedir(), '.gerak-motion', 'config.json');

const EDGE_DEFAULT_VOICES = {
  id: 'id-ID-ArdiNeural',
  'id-male': 'id-ID-ArdiNeural',
  'id-female': 'id-ID-GadisNeural',
  en: 'en-US-AndrewMultilingualNeural',
  'en-male': 'en-US-AndrewMultilingualNeural',
  'en-female': 'en-US-AvaMultilingualNeural',
};

const ELEVEN_DEFAULT_VOICE = 'pNInz6obpgDQGcFmaJgB'; // Adam (clear documentary narrator)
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

function readConfig() {
  try {
    if (existsSync(CONFIG_PATH)) return JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    // ignore malformed config
  }
  return {};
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

function elevenAlignmentToWords(alignment) {
  if (!alignment?.characters?.length) return [];
  const chars = alignment.characters;
  const starts = alignment.character_start_times_seconds || [];
  const ends = alignment.character_end_times_seconds || [];
  const words = [];
  let buf = '';
  let wStart = null;
  let wEnd = 0;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (/\s/.test(ch)) {
      if (buf) {
        words.push({ word: buf, start: Number(wStart.toFixed(3)), end: Number(wEnd.toFixed(3)) });
        buf = '';
        wStart = null;
      }
    } else {
      if (wStart === null) wStart = starts[i] ?? wEnd;
      wEnd = ends[i] ?? wStart + 0.08;
      buf += ch;
    }
  }
  if (buf) words.push({ word: buf, start: Number(wStart.toFixed(3)), end: Number(wEnd.toFixed(3)) });
  return words;
}

async function synthElevenLabs({ text, voiceId, apiKey, speed, modelId }) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      text,
      model_id: modelId || 'eleven_multilingual_v2',
      voice_settings: {
        stability: 0.48,
        similarity_boost: 0.78,
        style: 0.25,
        speed: Math.min(1.2, Math.max(0.7, speed || 1.0)),
      },
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`ElevenLabs HTTP ${res.status}: ${body.slice(0, 240)}`);
  }
  const json = await res.json();
  const audio = Buffer.from(json.audio_base64, 'base64');
  const words = elevenAlignmentToWords(json.alignment || json.normalized_alignment);
  return { audio, words };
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

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.script || !args.out) {
    console.error('Usage: node voice.mjs --script <script.json> --out <outDir>');
    process.exit(1);
  }

  const script = JSON.parse(readFileSync(resolve(args.script), 'utf8'));
  const outDir = resolve(args.out);
  mkdirSync(outDir, { recursive: true });

  const cfg = readConfig();
  const elevenKey = process.env.ELEVENLABS_API_KEY || cfg.elevenlabsApiKey || '';
  const geminiKey = process.env.GEMINI_API_KEY || cfg.geminiApiKey || '';
  const requestedProvider = args.provider || script.provider || 'auto';
  const provider =
    requestedProvider === 'elevenlabs'
      ? 'elevenlabs'
      : requestedProvider === 'gemini'
        ? 'gemini'
        : requestedProvider === 'edge'
          ? 'edge'
          : elevenKey
            ? 'elevenlabs'
            : geminiKey
              ? 'gemini'
              : 'edge';

  if (provider === 'elevenlabs' && !elevenKey) {
    console.error('ELEVENLABS_API_KEY belum diset. Jalankan setup-elevenlabs.mjs atau gunakan provider "auto"/"edge".');
    process.exit(1);
  }
  if (provider === 'gemini' && !geminiKey) {
    console.error('GEMINI_API_KEY belum diset. Jalankan setup-elevenlabs.mjs --gemini-key YOUR_KEY atau gunakan provider "auto"/"edge".');
    process.exit(1);
  }

  const lang = (script.language || 'id').toLowerCase();
  const speed = Number(script.speed || 1.0);
  const voiceChoice =
    args.voice && args.voice !== 'auto'
      ? args.voice
      : script.voice && script.voice !== 'auto'
        ? script.voice
        : provider === 'elevenlabs'
          ? cfg.elevenlabsVoiceId || ELEVEN_DEFAULT_VOICE
          : provider === 'gemini'
            ? cfg.geminiVoiceId || GEMINI_DEFAULT_VOICE
            : EDGE_DEFAULT_VOICES[lang] || EDGE_DEFAULT_VOICES[lang.slice(0, 2)] || EDGE_DEFAULT_VOICES.id;

  const sceneManifest = [];
  const allWords = [];
  const concatEntries = [];
  let cursorSec = 0;

  for (let i = 0; i < (script.scenes || []).length; i++) {
    const sc = script.scenes[i];
    const id = sc.id || `scene-${i + 1}`;
    const text = String(sc.narration ?? sc.text ?? '').trim();
    const padSec = Number(sc.padSec ?? 0.45);
    const clipExt = provider === 'gemini' ? 'wav' : 'mp3';
    const clipPath = join(outDir, `vo-${id}.${clipExt}`);
    const paddedPath = join(outDir, `vo-${id}-padded.wav`);

    if (!text) {
      const dur = Number(sc.durationSec || 3.5);
      execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', dur.toFixed(3), paddedPath], { stdio: 'ignore' });
      concatEntries.push(paddedPath);
      sceneManifest.push({ id, startSec: Number(cursorSec.toFixed(3)), endSec: Number((cursorSec + dur).toFixed(3)), durationSec: dur, audioDurationSec: 0, narration: '' });
      cursorSec += dur;
      continue;
    }

    let synth;
    if (provider === 'elevenlabs') {
      synth = await synthElevenLabs({ text, voiceId: voiceChoice, apiKey: elevenKey, speed, modelId: cfg.elevenlabsModelId });
    } else if (provider === 'gemini') {
      synth = await synthGemini({ text, voiceName: voiceChoice, apiKey: geminiKey, speed, modelId: cfg.geminiModelId });
    } else {
      synth = await synthEdgeNeural({ text, voiceName: voiceChoice, speed });
    }

    writeFileSync(clipPath, synth.audio);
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

    const localWords = synth.words?.length ? synth.words : proportionalWords(text, audioDur);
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

  const manifest = {
    provider,
    voice: voiceChoice,
    language: lang,
    totalDurationSec,
    ...(targetDurationSec ? { targetDurationSec, durationDeltaSec, withinTarget } : {}),
    voiceoverWav: masterWav,
    voiceoverMp3: masterMp3,
    scenes: sceneManifest,
    words: allWords,
  };
  const timingsPath = join(outDir, 'timings.json');
  writeFileSync(timingsPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(
    JSON.stringify({
      ok: true,
      provider,
      voice: voiceChoice,
      totalDurationSec,
      ...(targetDurationSec ? { targetDurationSec, durationDeltaSec, withinTarget, ...(durationNote ? { durationNote } : {}) } : {}),
      ...(warning ? { warning } : {}),
      scenes: sceneManifest.length,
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
