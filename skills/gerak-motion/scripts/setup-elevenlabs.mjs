#!/usr/bin/env node
/**
 * ElevenLabs connector for Gerak Motion (optional: without it voiceover still works FREE via Neural TTS).
 * Every command prints one JSON object on stdout. The API key is never printed in full.
 *
 *   node setup-elevenlabs.mjs --status                         # connected? which voice/model? credits left?
 *   node setup-elevenlabs.mjs --key sk_xxx [--model hemat]     # connect (validates the key first)
 *   node setup-elevenlabs.mjs --list-voices --gender male --language id [--age middle_aged] [--accent ...] [--search "narrator"] [--limit 12]
 *   node setup-elevenlabs.mjs --set-voice VOICE_ID             # remember the default narrator voice
 *   node setup-elevenlabs.mjs --model kualitas|hemat|<model_id>
 *   node setup-elevenlabs.mjs --preview VOICE_ID --out ./contoh.mp3 [--text "..."] [--language id]
 *   node setup-elevenlabs.mjs --clear                          # disconnect ElevenLabs only
 *   node setup-elevenlabs.mjs --gemini-key AIza... [--voice Orus]   # (Gemini TTS, kept for compatibility)
 *   node setup-elevenlabs.mjs --clear-all                      # forget every saved key
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  CONFIG_PATH,
  ELEVEN_MODELS,
  getSubscription,
  listVoices,
  maskKey,
  readConfig,
  resolveModelId,
  saveConfig,
  synthesize,
} from './elevenlabs.mjs';

const SAMPLE_TEXT = {
  id: 'Halo! Ini contoh suara saya untuk narasi video kamu. Enak didengar, kan?',
  en: 'Hi! This is a sample of my voice for your video narration. Sounds good, right?',
};

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const k = a.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) args[k] = true;
    else {
      args[k] = next;
      i++;
    }
  }
  return args;
}

function print(obj) {
  console.log(JSON.stringify(obj, null, 2));
}

function fail(error, extra = {}) {
  console.error(JSON.stringify({ ok: false, error, ...extra }, null, 2));
  process.exit(1);
}

function friendlyError(err) {
  if (err?.status === 401) return 'API key ElevenLabs ditolak (salah ketik atau sudah dihapus).';
  if (err?.status === 403) return 'API key ini tidak punya izin untuk aksi tersebut. Buat key baru dengan izin Text to Speech + Voices (read) + User (read).';
  if (err?.status === 404) return 'Voice ID tidak ditemukan di akun ElevenLabs ini.';
  if (err?.status === 402 || /quota|credit/i.test(err?.message)) return 'Kredit ElevenLabs habis atau tidak cukup.';
  return err?.message || String(err);
}

async function fetchVoiceName(apiKey, voiceId) {
  const res = await fetch(`https://api.elevenlabs.io/v1/voices/${encodeURIComponent(voiceId)}`, {
    headers: { 'xi-api-key': apiKey, accept: 'application/json' },
  });
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  const v = await res.json();
  return v.name || voiceId;
}

async function credits(apiKey) {
  try {
    return await getSubscription(apiKey);
  } catch {
    return null; // restricted keys cannot read the subscription; not fatal
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cfg = readConfig();

  if (args['clear-all']) {
    for (const k of ['elevenlabsApiKey', 'elevenlabsVoiceId', 'elevenlabsVoiceName', 'elevenlabsModelId', 'geminiApiKey', 'geminiVoiceId']) delete cfg[k];
    saveConfig(cfg);
    return print({ ok: true, status: 'cleared', fallback: 'Free Neural TTS (msedge-tts)' });
  }
  if (args.clear) {
    for (const k of ['elevenlabsApiKey', 'elevenlabsVoiceId', 'elevenlabsVoiceName', 'elevenlabsModelId']) delete cfg[k];
    saveConfig(cfg);
    return print({ ok: true, status: 'elevenlabs_disconnected', fallback: cfg.geminiApiKey ? 'Gemini TTS' : 'Free Neural TTS (msedge-tts)' });
  }

  if (args['gemini-key']) {
    cfg.geminiApiKey = args['gemini-key'];
    cfg.geminiVoiceId = typeof args.voice === 'string' ? args.voice : cfg.geminiVoiceId || 'Orus';
    saveConfig(cfg);
    return print({
      ok: true,
      provider: 'gemini',
      connected: true,
      configPath: CONFIG_PATH,
      activeVoiceId: cfg.geminiVoiceId,
      availableVoices: ['Orus', 'Kore', 'Puck', 'Charon', 'Aoede', 'Fenrir', 'Leda', 'Zephyr'],
    });
  }

  const newKey = typeof args.key === 'string' ? args.key.trim() : '';
  const apiKey = newKey || process.env.ELEVENLABS_API_KEY || cfg.elevenlabsApiKey || '';

  if (!apiKey) {
    return print({
      ok: true,
      connected: false,
      note: 'ElevenLabs belum tersambung. Voiceover tetap jalan GRATIS (id-ID-ArdiNeural / id-ID-GadisNeural).',
      howToConnect: 'Buat API key di elevenlabs.io → Developers → API Keys (izin: Text to Speech, Voices read, User read), lalu: node setup-elevenlabs.mjs --key YOUR_KEY',
    });
  }

  // Connect: validate before saving so a typo never silently breaks the next render.
  if (newKey) {
    try {
      await listVoices(newKey, { pageSize: 1 });
    } catch (err) {
      return fail(friendlyError(err));
    }
    cfg.elevenlabsApiKey = newKey;
  }

  if (typeof args.model === 'string') cfg.elevenlabsModelId = resolveModelId(args.model);

  const voiceToSet = typeof args['set-voice'] === 'string' ? args['set-voice'] : newKey && typeof args.voice === 'string' ? args.voice : null;
  if (voiceToSet) {
    try {
      cfg.elevenlabsVoiceName = await fetchVoiceName(apiKey, voiceToSet);
    } catch (err) {
      return fail(friendlyError(err));
    }
    cfg.elevenlabsVoiceId = voiceToSet;
  }

  if (newKey || voiceToSet || typeof args.model === 'string') saveConfig(cfg);

  if (args['list-voices']) {
    try {
      const voices = await listVoices(apiKey, {
        gender: typeof args.gender === 'string' ? args.gender : undefined,
        age: typeof args.age === 'string' ? args.age : undefined,
        accent: typeof args.accent === 'string' ? args.accent : undefined,
        search: typeof args.search === 'string' ? args.search : undefined,
        language: typeof args.language === 'string' ? args.language : undefined,
        category: typeof args.category === 'string' ? args.category : undefined,
        pageSize: Number(args.limit || 12),
      });
      return print({
        ok: true,
        count: voices.length,
        activeVoiceId: cfg.elevenlabsVoiceId || null,
        voices,
        tip: voices.length
          ? 'previewUrl = contoh suara gratis (biasanya bahasa Inggris). Untuk contoh bahasa Indonesia pakai --preview VOICE_ID (memakai ±80 kredit).'
          : 'Tidak ada suara yang cocok. Longgarkan filter, atau simpan suara dari Voice Library di elevenlabs.io (Voices → Library → Add to My Voices).',
      });
    } catch (err) {
      return fail(friendlyError(err));
    }
  }

  if (args.preview) {
    const voiceId = typeof args.preview === 'string' ? args.preview : cfg.elevenlabsVoiceId;
    if (!voiceId) return fail('Sebutkan voice: --preview VOICE_ID');
    const lang = typeof args.language === 'string' ? args.language.slice(0, 2) : 'id';
    const text = typeof args.text === 'string' ? args.text : SAMPLE_TEXT[lang] || SAMPLE_TEXT.id;
    const out = resolve(typeof args.out === 'string' ? args.out : `./elevenlabs-preview-${voiceId}.mp3`);
    try {
      const { audio } = await synthesize({ text, voiceId, apiKey, modelId: cfg.elevenlabsModelId, language: lang });
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, audio);
      return print({ ok: true, voiceId, previewPath: out, charactersUsed: text.length });
    } catch (err) {
      return fail(friendlyError(err));
    }
  }

  // Default / --status / after --key, --set-voice, --model: report the connection.
  const sub = await credits(apiKey);
  return print({
    ok: true,
    connected: true,
    configPath: CONFIG_PATH,
    key: maskKey(apiKey),
    keySource: newKey || cfg.elevenlabsApiKey === apiKey ? 'config' : 'env',
    activeVoice: cfg.elevenlabsVoiceId ? { id: cfg.elevenlabsVoiceId, name: cfg.elevenlabsVoiceName || null } : null,
    model: cfg.elevenlabsModelId || ELEVEN_MODELS.kualitas.id,
    models: Object.fromEntries(Object.entries(ELEVEN_MODELS).map(([k, m]) => [k, m.label])),
    ...(sub ? { credits: { remaining: sub.remaining, limit: sub.limit, tier: sub.tier, resetsAt: sub.resetsAt } } : {}),
    ...(cfg.elevenlabsVoiceId ? {} : { nextStep: 'Pilih suara: --list-voices --gender male|female --language id, lalu --set-voice VOICE_ID' }),
  });
}

main().catch((e) => fail(friendlyError(e)));
