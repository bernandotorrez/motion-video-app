/**
 * Shared ElevenLabs client + config store for voice.mjs and setup-elevenlabs.mjs.
 * Config lives in ~/.gerak-motion/config.json (mode 0600) so the key never lands in a video folder.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export const CONFIG_PATH = join(homedir(), '.gerak-motion', 'config.json');
const API = 'https://api.elevenlabs.io';

// Friendly names the wizard shows; any other model id is passed through as-is.
export const ELEVEN_MODELS = {
  kualitas: { id: 'eleven_multilingual_v2', label: 'Kualitas terbaik (Multilingual v2)', creditPerChar: 1 },
  hemat: { id: 'eleven_flash_v2_5', label: 'Hemat kredit ±50% (Flash v2.5)', creditPerChar: 0.5 },
};
export const DEFAULT_ELEVEN_MODEL = ELEVEN_MODELS.kualitas.id;

export function readConfig() {
  try {
    if (existsSync(CONFIG_PATH)) return JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    // malformed config behaves like an empty one
  }
  return {};
}

export function saveConfig(cfg) {
  mkdirSync(dirname(CONFIG_PATH), { recursive: true });
  writeFileSync(CONFIG_PATH, `${JSON.stringify(cfg, null, 2)}\n`, { mode: 0o600 });
}

export function resolveModelId(nameOrId) {
  if (!nameOrId) return DEFAULT_ELEVEN_MODEL;
  return ELEVEN_MODELS[nameOrId]?.id || nameOrId;
}

export function creditPerChar(modelId) {
  const hit = Object.values(ELEVEN_MODELS).find((m) => m.id === modelId);
  // Flash/turbo models are billed at roughly half; unknown models are assumed full price so the estimate errs high.
  return hit ? hit.creditPerChar : /flash|turbo/.test(modelId) ? 0.5 : 1;
}

export function maskKey(key) {
  if (!key) return null;
  return key.length <= 8 ? '****' : `${key.slice(0, 3)}…${key.slice(-4)}`;
}

export class ElevenError extends Error {
  constructor(status, body) {
    super(`ElevenLabs HTTP ${status}: ${String(body).slice(0, 300)}`);
    this.status = status;
    // 4xx (except 429) means bad key, no credit, or a bad voice id: retrying only wastes time.
    this.retryable = status === 429 || status >= 500;
  }
}

async function call(path, { apiKey, method = 'GET', body, query } = {}) {
  const url = new URL(path, API);
  for (const [k, v] of Object.entries(query || {})) {
    if (v === undefined || v === null || v === '') continue;
    url.searchParams.set(k, String(v));
  }
  const res = await fetch(url, {
    method,
    headers: {
      'xi-api-key': apiKey,
      accept: 'application/json',
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new ElevenError(res.status, await res.text().catch(() => ''));
  return res.json();
}

export async function getSubscription(apiKey) {
  const s = await call('/v1/user/subscription', { apiKey });
  const limit = Number(s.character_limit || 0);
  const used = Number(s.character_count || 0);
  return {
    tier: s.tier,
    status: s.status,
    used,
    limit,
    remaining: Math.max(0, limit - used),
    resetsAt: s.next_character_count_reset_unix ? new Date(s.next_character_count_reset_unix * 1000).toISOString().slice(0, 10) : null,
  };
}

function summarizeVoice(v) {
  const labels = v.labels || {};
  const langs = [...new Set((v.verified_languages || []).map((l) => l.language).filter(Boolean))];
  const idPreview = (v.verified_languages || []).find((l) => l.language === 'id' && l.preview_url)?.preview_url;
  return {
    id: v.voice_id,
    name: v.name,
    category: v.category,
    gender: labels.gender || null,
    age: labels.age || null,
    accent: labels.accent || null,
    useCase: labels.use_case || labels.usecase || null,
    description: labels.description || v.description || null,
    languages: langs,
    previewUrl: idPreview || v.preview_url || null,
  };
}

/**
 * Lists voices in the user's account (premade + saved from the Voice Library + clones).
 * `language` is not sent as a filter: most premade voices carry no language label yet speak it fine
 * through the multilingual models, so voices verified for that language are sorted first instead.
 */
export async function listVoices(apiKey, { search, gender, age, accent, language, category, pageSize = 30 } = {}) {
  const out = [];
  let token = null;
  do {
    const page = await call('/v2/voices', {
      apiKey,
      query: {
        search,
        gender,
        age,
        accent,
        category,
        page_size: Math.min(100, pageSize),
        include_total_count: false,
        next_page_token: token,
      },
    });
    out.push(...(page.voices || []).map(summarizeVoice));
    token = page.has_more ? page.next_page_token : null;
  } while (token && out.length < pageSize);
  const picked = out.slice(0, pageSize);
  if (!language) return picked;
  const lang = language.toLowerCase().slice(0, 2);
  return picked
    .map((v) => ({ ...v, verifiedForLanguage: v.languages.includes(lang) }))
    .sort((a, b) => Number(b.verifiedForLanguage) - Number(a.verifiedForLanguage));
}

function alignmentToWords(alignment) {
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

export async function synthesize({ text, voiceId, apiKey, speed = 1, modelId, language, previousText, nextText, voiceSettings }) {
  const model = resolveModelId(modelId);
  const json = await call(`/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps`, {
    apiKey,
    method: 'POST',
    body: {
      text,
      model_id: model,
      // Multilingual v2 rejects language_code; newer models use it to stop accent drift on short lines.
      ...(language && model !== 'eleven_multilingual_v2' ? { language_code: language } : {}),
      ...(previousText ? { previous_text: previousText } : {}),
      ...(nextText ? { next_text: nextText } : {}),
      voice_settings: {
        stability: 0.48,
        similarity_boost: 0.78,
        style: 0.25,
        use_speaker_boost: true,
        ...(voiceSettings || {}),
        speed: Math.min(1.2, Math.max(0.7, Number(speed) || 1)),
      },
    },
  });
  if (!json.audio_base64) throw new ElevenError(502, 'response had no audio');
  return {
    audio: Buffer.from(json.audio_base64, 'base64'),
    words: alignmentToWords(json.alignment || json.normalized_alignment),
  };
}
