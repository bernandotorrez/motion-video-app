#!/usr/bin/env node
/**
 * Helper mudah untuk menyambungkan ElevenLabs (opsional — tanpa ini voiceover tetap jalan GRATIS pakai Neural TTS).
 *
 * Contoh:
 *   node setup-elevenlabs.mjs --key sk_xxxxxxxx
 *   node setup-elevenlabs.mjs --key sk_xxxxxxxx --voice pNInz6obpgDQGcFmaJgB
 *   node setup-elevenlabs.mjs --list-voices
 *   node setup-elevenlabs.mjs --clear
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const CONFIG_PATH = join(homedir(), '.gerak-motion', 'config.json');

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

function loadCfg() {
  try {
    if (existsSync(CONFIG_PATH)) return JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    // ignore
  }
  return {};
}

function saveCfg(cfg) {
  mkdirSync(dirname(CONFIG_PATH), { recursive: true });
  writeFileSync(CONFIG_PATH, `${JSON.stringify(cfg, null, 2)}\n`, { mode: 0o600 });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cfg = loadCfg();

  if (args.clear) {
    delete cfg.elevenlabsApiKey;
    delete cfg.elevenlabsVoiceId;
    delete cfg.geminiApiKey;
    delete cfg.geminiVoiceId;
    saveCfg(cfg);
    console.log(JSON.stringify({ ok: true, status: 'cleared', fallback: 'Free Neural TTS (msedge-tts)' }));
    return;
  }

  if (args['gemini-key']) {
    cfg.geminiApiKey = args['gemini-key'];
    if (args.voice) cfg.geminiVoiceId = args.voice;
    else if (!cfg.geminiVoiceId) cfg.geminiVoiceId = 'Orus';
    saveCfg(cfg);
    console.log(
      JSON.stringify({
        ok: true,
        provider: 'gemini',
        connected: true,
        configPath: CONFIG_PATH,
        activeVoiceId: cfg.geminiVoiceId,
        availableVoices: ['Orus', 'Kore', 'Puck', 'Charon', 'Aoede', 'Fenrir', 'Leda', 'Zephyr'],
      }, null, 2),
    );
    return;
  }

  const key = args.key || process.env.ELEVENLABS_API_KEY || cfg.elevenlabsApiKey;
  if (!key) {
    console.log(
      JSON.stringify({
        ok: true,
        connected: false,
        note: 'Belum ada API key ElevenLabs. Voiceover otomatis memakai Neural TTS gratis (id-ID-ArdiNeural / id-ID-GadisNeural). Untuk pakai ElevenLabs, jalankan: node setup-elevenlabs.mjs --key YOUR_KEY',
      }),
    );
    return;
  }

  const res = await fetch('https://api.elevenlabs.io/v1/voices', {
    headers: { 'xi-api-key': key },
  });
  if (!res.ok) {
    console.error(JSON.stringify({ ok: false, error: `API key ElevenLabs ditolak (HTTP ${res.status})` }));
    process.exit(1);
  }
  const data = await res.json();
  const voices = (data.voices || []).slice(0, 15).map((v) => ({ id: v.voice_id, name: v.name, category: v.category }));

  if (args['list-voices']) {
    console.log(JSON.stringify({ ok: true, voices }, null, 2));
    return;
  }

  cfg.elevenlabsApiKey = key;
  if (args.voice) cfg.elevenlabsVoiceId = args.voice;
  else if (!cfg.elevenlabsVoiceId && voices[0]) cfg.elevenlabsVoiceId = voices[0].id;
  if (args.model) cfg.elevenlabsModelId = args.model;
  saveCfg(cfg);

  console.log(
    JSON.stringify({
      ok: true,
      connected: true,
      configPath: CONFIG_PATH,
      activeVoiceId: cfg.elevenlabsVoiceId,
      availableVoicesCount: (data.voices || []).length,
      sampleVoices: voices.slice(0, 6),
    }, null, 2),
  );
}

main().catch((e) => {
  console.error(e?.message || String(e));
  process.exit(1);
});
