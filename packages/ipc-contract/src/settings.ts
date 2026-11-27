import { z } from 'zod';
import { CRITIC_MODES } from './ai';

/** Versi skema berkas `settings.json`. Naikkan bersama entri baru di `SETTINGS_MIGRATIONS`. */
export const SETTINGS_VERSION = 1;

export const LOCALES = ['id', 'en'] as const;
export const THEME_PREFERENCES = ['system', 'light', 'dark', 'high-contrast'] as const;
export const AI_PROVIDERS = ['anthropic', 'google', 'custom'] as const;
export const TTS_PROVIDERS = ['none', 'elevenlabs', 'gemini'] as const;
export const RENDER_PRESETS = ['draft', 'standard', 'high'] as const;

/** Nama header tambahan yang boleh dikirim ke penyedia kustom (docs/04 §1.4). Nilainya tak boleh memuat data proyek. */
export const ALLOWED_EXTRA_HEADERS = ['HTTP-Referer', 'X-Title'] as const;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** `https://` untuk semua host; `http://` hanya untuk model lokal. Skema lain (file:, ftp:, …) ditolak. */
export function isAllowedBaseUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.username || url.password) return false; // kredensial di URL akan bocor ke log/UI
  if (url.protocol === 'https:') return true;
  return url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname);
}

const ModelName = z.string().min(1).max(200);

export const AIProfile = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/, 'id profil: huruf kecil, angka, dan -'),
  name: z.string().min(1).max(60),
  protocol: z.enum(['openai-chat', 'anthropic-messages']),
  baseUrl: z.string().max(300).refine(isAllowedBaseUrl, 'baseUrl harus https:// (atau http:// untuk localhost)'),
  models: z.strictObject({
    plan: ModelName,
    scene: ModelName,
    edit: ModelName,
    light: ModelName,
    vision: ModelName.optional(),
  }),
  extraHeaders: z
    .record(z.string(), z.string().max(200))
    .refine((h) => Object.keys(h).every((k) => (ALLOWED_EXTRA_HEADERS as readonly string[]).includes(k)), {
      message: `extraHeaders hanya boleh: ${ALLOWED_EXTRA_HEADERS.join(', ')}`,
    })
    .optional(),
  /** Hasil probe terakhir + isian manual. Bentuk pastinya ditetapkan di T-040; di sini hanya disimpan. */
  capabilities: z.record(z.string(), z.unknown()).optional(),
  probedAt: z.iso.datetime().optional(),
});
export type AIProfileData = z.infer<typeof AIProfile>;

const Appearance = z.strictObject({
  theme: z.enum(THEME_PREFERENCES).default('system'),
  reducedMotion: z.enum(['system', 'on', 'off']).default('system'),
  uiScale: z.number().min(0.9).max(1.5).default(1),
});

/**
 * Model default tiap tahap berada di `packages/ai/src/models.ts`; kolom kosong berarti "pakai default",
 * sehingga ID model tidak pernah disalin ke berkas pengguna dan tidak basi saat model diganti.
 */
const AIModels = z.strictObject({
  plan: ModelName.optional(),
  scene: ModelName.optional(),
  edit: ModelName.optional(),
  light: ModelName.optional(),
});

const AI = z.strictObject({
  provider: z.enum(AI_PROVIDERS).default('anthropic'),
  activeProfileId: z.string().optional(),
  profiles: z.array(AIProfile).max(20).default([]),
  models: AIModels.default({}),
  maxParallel: z.number().int().min(1).max(8).default(3),
  criticMode: z.enum(CRITIC_MODES).default('fast'),
  /** Elemen code (Pro): `off` = AI tidak menawarkannya dan elemen yang ada tidak dijalankan. */
  codeScenes: z.enum(['auto', 'off']).default('auto'),
});

/**
 * Patch parsial TIDAK boleh memakai `.partial()` pada skema ber-`default`: Zod mengisi kolom yang tidak dikirim dengan
 * nilai bawaan, sehingga `{ appearance: { uiScale } }` ikut mereset `theme` dan `reducedMotion`. Skema patch di bawah
 * sengaja eksplisit dan tanpa default (nilai pada tipe `Settings` tetap sumber batas/rentangnya).
 */
const AppearancePatch = z.strictObject({
  theme: z.enum(THEME_PREFERENCES).optional(),
  reducedMotion: z.enum(['system', 'on', 'off']).optional(),
  uiScale: z.number().min(0.9).max(1.5).optional(),
});

const TTS = z.strictObject({
  provider: z.enum(TTS_PROVIDERS).default('none'),
  voiceId: z.string().max(120).optional(),
  speed: z.number().min(0.7).max(1.3).default(1),
});

const TTSPatch = z.strictObject({
  provider: z.enum(TTS_PROVIDERS).optional(),
  voiceId: z.string().max(120).optional(),
  speed: z.number().min(0.7).max(1.3).optional(),
});

const RenderPatch = z.strictObject({
  workers: z.number().int().min(1).max(8).optional(),
  defaultPreset: z.enum(RENDER_PRESETS).optional(),
  outputDir: z.string().max(1000).optional(),
  hwAccel: z.boolean().optional(),
});

const Render = z.strictObject({
  workers: z.number().int().min(1).max(8).default(2),
  defaultPreset: z.enum(RENDER_PRESETS).default('standard'),
  /** Kosong = pakai default OS (Documents/Gerak Studio/Hasil), diisi oleh main saat pertama dijalankan. */
  outputDir: z.string().max(1000).default(''),
  hwAccel: z.boolean().default(true),
});

export const Settings = z
  .strictObject({
    version: z.literal(SETTINGS_VERSION).default(SETTINGS_VERSION),
    locale: z.enum(LOCALES).default('id'),
    appearance: Appearance.default({ theme: 'system', reducedMotion: 'system', uiScale: 1 }),
    ai: AI.default({ provider: 'anthropic', profiles: [], models: {}, maxParallel: 3, criticMode: 'fast', codeScenes: 'auto' }),
    tts: TTS.default({ provider: 'none', speed: 1 }),
    render: Render.default({ workers: 2, defaultPreset: 'standard', outputDir: '', hwAccel: true }),
    projectsDir: z.string().max(1000).default(''),
    /** Onboarding 4 langkah sudah selesai (docs/06 §4.1). Pengguna yang sudah punya key dianggap selesai oleh gerbang rute. */
    onboardingCompleted: z.boolean().default(false),
    /** Dikunci `false`: aplikasi tidak mengirim telemetri (NFR privasi). */
    telemetry: z.strictObject({ enabled: z.literal(false).default(false) }).default({ enabled: false }),
  })
  .superRefine((s, ctx) => {
    const ids = s.ai.profiles.map((p) => p.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', path: ['ai', 'profiles'], message: 'id profil harus unik' });
    }
    if (s.ai.activeProfileId !== undefined && !ids.includes(s.ai.activeProfileId)) {
      ctx.addIssue({ code: 'custom', path: ['ai', 'activeProfileId'], message: 'activeProfileId tidak merujuk profil yang ada' });
    }
    if (s.ai.provider === 'custom' && s.ai.activeProfileId === undefined) {
      ctx.addIssue({ code: 'custom', path: ['ai', 'activeProfileId'], message: 'penyedia kustom memerlukan profil aktif' });
    }
  });
export type SettingsData = z.infer<typeof Settings>;

/**
 * Perubahan sebagian: objek digabung per-kunci (rekursif), array (mis. `ai.profiles`) diganti utuh.
 * `version` tidak boleh diubah dari luar.
 */
export const SettingsPatch = z.strictObject({
  locale: z.enum(LOCALES).optional(),
  appearance: AppearancePatch.optional(),
  ai: z
    .strictObject({
      provider: z.enum(AI_PROVIDERS).optional(),
      activeProfileId: z.string().optional(),
      profiles: z.array(AIProfile).max(20).optional(),
      models: AIModels.optional(),
      maxParallel: z.number().int().min(1).max(8).optional(),
      criticMode: z.enum(CRITIC_MODES).optional(),
      codeScenes: z.enum(['auto', 'off']).optional(),
    })
    .optional(),
  tts: TTSPatch.optional(),
  render: RenderPatch.optional(),
  projectsDir: z.string().max(1000).optional(),
  onboardingCompleted: z.boolean().optional(),
});
export type SettingsPatchData = z.infer<typeof SettingsPatch>;

type Plain = Record<string, unknown>;
const isPlain = (v: unknown): v is Plain => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Gabungan rekursif murni; nilai `undefined` pada patch diabaikan. */
export function mergeSettings(current: SettingsData, patch: SettingsPatchData): unknown {
  const merge = (base: unknown, change: unknown): unknown => {
    if (!isPlain(base) || !isPlain(change)) return change;
    const out: Plain = { ...base };
    for (const [k, v] of Object.entries(change)) {
      if (v === undefined) continue;
      out[k] = k in base ? merge(base[k], v) : v;
    }
    return out;
  };
  return merge(current, patch);
}

type Migration = (raw: Plain) => Plain;
/**
 * `SETTINGS_MIGRATIONS[n]` mengubah berkas versi n menjadi versi n+1. Berkas lama tanpa `version` dianggap
 * versi 0 (praalfa) dan hanya perlu diberi nomor versi.
 */
export const SETTINGS_MIGRATIONS: Record<number, Migration> = {
  0: (raw) => ({ ...raw, version: 1 }),
};

export type MigrationResult = { ok: true; value: Plain } | { ok: false; reason: 'not-object' | 'too-new' | 'bad-version' };

export function migrateSettings(raw: unknown, migrations: Record<number, Migration> = SETTINGS_MIGRATIONS, target = SETTINGS_VERSION): MigrationResult {
  if (!isPlain(raw)) return { ok: false, reason: 'not-object' };
  let version = raw['version'] ?? 0;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) return { ok: false, reason: 'bad-version' };
  if (version > target) return { ok: false, reason: 'too-new' };
  let current: Plain = raw;
  while (version < target) {
    const step = migrations[version];
    if (!step) return { ok: false, reason: 'bad-version' };
    current = step(current);
    version += 1;
  }
  return { ok: true, value: current };
}
