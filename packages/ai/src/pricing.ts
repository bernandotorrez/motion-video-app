import { CLAUDE_MODELS, GEMINI_MODELS, defaultModelsFor, type QualityMode, type StageModels } from './models';
import type { Usage } from './providers/types';

/**
 * Tabel harga dan asumsi estimasi. SEMUA angka di sini perkiraan dan harus diperbarui manual (docs/04 §2): ubah
 * `PRICING_UPDATED` bersama angkanya agar UI bisa menampilkan "per <tanggal>". Komponen UI tidak boleh menulis harga sendiri.
 */
export const PRICING_UPDATED = '2026-11-22';
/** Kurs tetap perkiraan (bukan kurs real-time; aplikasi tidak memanggil layanan kurs). */
export const USD_TO_IDR = 16_500;

export interface ModelPrice {
  /** USD per 1 juta token. */
  inputPerMTok: number;
  outputPerMTok: number;
  cacheReadPerMTok?: number;
  cacheWritePerMTok?: number;
}

/** Cache write 5 menit = 1,25× harga input; cache read mengikuti rasio 0,05× yang sama dengan Sonnet/Opus. */
const claudePrice = (input: number, output: number, cacheRead: number): ModelPrice => ({
  inputPerMTok: input,
  outputPerMTok: output,
  cacheReadPerMTok: cacheRead,
  cacheWritePerMTok: input * 1.25,
});

const geminiPrice = (input: number, output: number, cacheRead: number): ModelPrice => ({
  inputPerMTok: input,
  outputPerMTok: output,
  cacheReadPerMTok: cacheRead,
  cacheWritePerMTok: input,
});

/** Harga per ID model; kuncinya selalu berasal dari `models.ts` (ID model hanya ditulis di models.ts). */
export const MODEL_PRICES: Readonly<Record<string, ModelPrice>> = {
  [CLAUDE_MODELS.sonnet]: claudePrice(2, 10, 0.1),
  [CLAUDE_MODELS.haiku]: claudePrice(0.1, 0.5, 0.005),
  [CLAUDE_MODELS.opus]: claudePrice(4, 20, 0.2),
  [GEMINI_MODELS.pro]: geminiPrice(1.25, 10, 0.3125),
  [GEMINI_MODELS.flash]: geminiPrice(0.3, 2.5, 0.075),
  [GEMINI_MODELS.flashLite]: geminiPrice(0.1, 0.4, 0.025),
};

/** Harga isian pengguna untuk profil kustom (`ProviderCapabilities.pricing`); tanpa cache. */
export interface CustomPricing {
  inputPerMTok: number;
  outputPerMTok: number;
}

const isFiniteNonNegative = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

/** Menarik harga dari `capabilities` longgar milik profil; nilai rusak diabaikan (bukan dianggap gratis). */
export function customPricingFrom(capabilities: Record<string, unknown> | undefined): CustomPricing | undefined {
  const p = capabilities?.['pricing'];
  if (typeof p !== 'object' || p === null) return undefined;
  const { inputPerMTok, outputPerMTok } = p as Record<string, unknown>;
  return isFiniteNonNegative(inputPerMTok) && isFiniteNonNegative(outputPerMTok) ? { inputPerMTok, outputPerMTok } : undefined;
}

/** Harga isian pengguna menang atas tabel; model yang tidak dikenal tanpa isian → `undefined` (harga tidak diketahui). */
export function priceFor(model: string, custom?: CustomPricing): ModelPrice | undefined {
  if (custom) return { ...custom };
  return MODEL_PRICES[model];
}

/** Heuristik 4 karakter/token (docs/04 §2); dipakai bila endpoint hitung-token tidak tersedia. */
export const CHARS_PER_TOKEN = 4;
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

const perToken = (usd: number | undefined, fallback: number) => (usd ?? fallback) / 1_000_000;

/** Biaya sebenarnya (USD) dari usage yang dilaporkan penyedia. Cache tanpa harga khusus ditagih sebagai input biasa. */
export function usageCostUsd(usage: Usage, price: ModelPrice): number {
  return (
    usage.input * perToken(price.inputPerMTok, 0) +
    usage.output * perToken(price.outputPerMTok, 0) +
    (usage.cacheRead ?? 0) * perToken(price.cacheReadPerMTok, price.inputPerMTok) +
    (usage.cacheWrite ?? 0) * perToken(price.cacheWritePerMTok, price.inputPerMTok)
  );
}

/**
 * Asumsi token per tahap (hasil ukuran prompt nyata di `prompts/` + rata-rata fixture). Cukup kasar karena yang
 * dijanjikan ke pengguna adalah rentang, bukan angka tunggal.
 */
export const ESTIMATE_ASSUMPTIONS = {
  /** Blok system statis (aturan + katalog elemen + theme pack): ditulis ke cache sekali, dibaca tiap adegan. */
  planSystemTokens: 3_000,
  sceneSystemTokens: 9_000,
  /** Pesan pengguna tiap adegan di luar blok system (narasi, deskripsi visual, konteks adegan sekitar). */
  sceneUserTokens: 700,
  planOutputTokensPerScene: 260,
  sceneOutputTokens: 2_000,
  /** Durasi rata-rata satu adegan bila jumlahnya belum ditentukan. */
  secondsPerScene: 6,
  /** Dasar rentang: tanpa perbaikan sama sekali vs sebagian adegan perlu satu putaran REPAIR. */
  lowFactor: 0.8,
  highRepairShare: 0.35,
  highFactor: 1.25,
  /** Detik per tahap pada model Sonnet; model lain dikalikan `speedFactor`. */
  planSeconds: 12,
  sceneSeconds: 28,
  /** Stage CRITIC: 3 gambar PNG 540px + ringkasan adegan per panggilan. */
  criticSystemTokens: 2_800,
  criticUserTokens: 3_600,
  criticOutputTokens: 350,
  criticSeconds: 6,
} as const;

const SPEED_FACTOR: Readonly<Record<string, number>> = {
  [CLAUDE_MODELS.haiku]: 0.5,
  [CLAUDE_MODELS.sonnet]: 1,
  [CLAUDE_MODELS.opus]: 1.8,
  [GEMINI_MODELS.flashLite]: 0.4,
  [GEMINI_MODELS.flash]: 0.6,
  [GEMINI_MODELS.pro]: 1.2,
};

export interface EstimateInput {
  /** Brief mentah pengguna (hanya panjangnya yang dipakai). */
  brief: string;
  /** Penyedia aktif untuk menentukan tabel model default. */
  provider?: 'anthropic' | 'google' | 'custom';
  /** Jumlah adegan bila sudah diketahui (mis. setelah storyboard); selain itu diturunkan dari durasi. */
  sceneCount?: number;
  /** Durasi target video (detik). */
  durationSec?: number;
  mode?: QualityMode;
  /** Model dari settings (kolom kosong = default `models.ts`). */
  models?: Partial<StageModels>;
  /** "Langsung jadi": storyboard dilewati, tetapi perencanaan tetap satu panggilan. */
  skipStoryboard?: boolean;
  /** Konkurensi pembuatan adegan (settings.ai.maxParallel). */
  maxParallel?: number;
  /** Harga profil kustom bila penyedia aktif adalah profil kustom. */
  customPricing?: CustomPricing;
  /** Mode Stage CRITIC (off | fast | full). Default `fast`. */
  criticMode?: 'off' | 'fast' | 'full';
}

export interface StageEstimate {
  stage: 'plan' | 'scenes' | 'critic';
  model: string;
  calls: number;
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number };
  /** `undefined` bila harga model tidak diketahui. */
  usd?: number;
}

export interface CostRange {
  low: number;
  expected: number;
  high: number;
}

export interface CostEstimate {
  /** Selalu `true`: UI wajib menandainya sebagai perkiraan. */
  approximate: true;
  /** Tanggal tabel harga ini diperbarui (YYYY-MM-DD). */
  priceUpdated: string;
  sceneCount: number;
  stages: StageEstimate[];
  tokens: { input: number; output: number; cached: number };
  /** `undefined` bila ada tahap yang modelnya tidak punya harga; jangan tampilkan angka menyesatkan. */
  usd?: CostRange;
  idr?: CostRange;
  seconds: { low: number; high: number };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;

/** Jumlah adegan: yang diketahui menang; selain itu ±6 dtk/adegan dari durasi target, dibatasi 1–40. */
export function resolveSceneCount(input: Pick<EstimateInput, 'sceneCount' | 'durationSec'>): number {
  if (input.sceneCount !== undefined && Number.isFinite(input.sceneCount)) return clamp(Math.round(input.sceneCount), 1, 40);
  const seconds = input.durationSec !== undefined && Number.isFinite(input.durationSec) ? input.durationSec : 30;
  return clamp(Math.round(seconds / ESTIMATE_ASSUMPTIONS.secondsPerScene), 1, 40);
}

/** Estimasi sebelum generate: brief → (storyboard) → N adegan paralel. Murni dan deterministik. */
export function estimateGeneration(input: EstimateInput): CostEstimate {
  const a = ESTIMATE_ASSUMPTIONS;
  const fallbackProvider = input.provider === 'google' ? 'google' : 'anthropic';
  const models = { ...defaultModelsFor(fallbackProvider, input.mode ?? 'balanced'), ...definedOnly(input.models) };
  const sceneCount = resolveSceneCount(input);
  const briefTokens = estimateTokens(input.brief);

  // Tahap perencanaan: satu panggilan; system ditulis ke cache lalu dibayar sebagai cache write.
  const plan = {
    input: briefTokens + 200,
    output: sceneCount * a.planOutputTokensPerScene,
    cacheRead: 0,
    cacheWrite: a.planSystemTokens,
  };
  // Tahap adegan: panggilan pertama menulis cache, sisanya membaca (docs/04 §1: adegan paralel berbagi cache).
  const scenes = {
    input: sceneCount * a.sceneUserTokens + Math.min(briefTokens, 600),
    output: sceneCount * a.sceneOutputTokens,
    cacheRead: Math.max(0, sceneCount - 1) * a.sceneSystemTokens,
    cacheWrite: a.sceneSystemTokens,
  };

  const criticMode = input.criticMode ?? 'fast';
  const criticCalls = criticMode === 'off' ? 0 : criticMode === 'fast' ? 1 : sceneCount;
  const critic =
    criticCalls > 0
      ? {
          input: criticCalls * a.criticUserTokens,
          output: criticCalls * a.criticOutputTokens,
          cacheRead: Math.max(0, criticCalls - 1) * a.criticSystemTokens,
          cacheWrite: a.criticSystemTokens,
        }
      : { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

  const stageList: { stage: StageEstimate['stage']; model: string; calls: number; tokens: StageEstimate['tokens'] }[] = [
    { stage: 'plan', model: models.plan, calls: 1, tokens: plan },
    { stage: 'scenes', model: models.scene, calls: sceneCount, tokens: scenes },
    ...(criticCalls > 0 ? [{ stage: 'critic' as const, model: models.scene, calls: criticCalls, tokens: critic }] : []),
  ];

  const stages: StageEstimate[] = stageList.map((s) => {
    const price = priceFor(s.model, input.customPricing);
    const usd = price ? usageCostUsd({ input: s.tokens.input, output: s.tokens.output, cacheRead: s.tokens.cacheRead, cacheWrite: s.tokens.cacheWrite }, price) : undefined;
    return usd === undefined ? { ...s } : { ...s, usd };
  });

  const total = stages.reduce<number | undefined>((sum, s) => (sum === undefined || s.usd === undefined ? undefined : sum + s.usd), 0);
  // Perbaikan menambah ±35% adegan yang diulang satu kali; batas bawah mengandaikan semua lolos sekali jalan.
  const high = total === undefined ? undefined : total * (1 + a.highRepairShare) * a.highFactor;
  const usd: CostRange | undefined =
    total === undefined || high === undefined ? undefined : { low: total * a.lowFactor, expected: total, high };

  const maxParallel = clamp(Math.round(input.maxParallel ?? 3), 1, 8);
  const speed = (m: string) => SPEED_FACTOR[m] ?? 1;
  // Adegan pertama berjalan sendirian (pemanasan cache, stages/animate.ts), sisanya paralel.
  const sceneRounds = 1 + Math.ceil(Math.max(0, sceneCount - 1) / maxParallel);
  const expectedSeconds =
    a.planSeconds * speed(models.plan) +
    sceneRounds * a.sceneSeconds * speed(models.scene) +
    criticCalls * a.criticSeconds * speed(models.scene);

  const tokens = {
    input: plan.input + scenes.input + critic.input,
    output: plan.output + scenes.output + critic.output,
    cached: plan.cacheWrite + scenes.cacheWrite + scenes.cacheRead + critic.cacheWrite + critic.cacheRead,
  };

  return {
    approximate: true,
    priceUpdated: PRICING_UPDATED,
    sceneCount,
    stages,
    tokens,
    ...(usd ? { usd: roundRange(usd, 4), idr: roundRange(scaleRange(usd, USD_TO_IDR), 0) } : {}),
    seconds: { low: Math.round(expectedSeconds * 0.7), high: Math.round(expectedSeconds * (input.skipStoryboard ? 1.6 : 1.9)) },
  };
}

function definedOnly<T extends object>(obj: T | undefined): Partial<T> {
  if (!obj) return {};
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}

const scaleRange = (r: CostRange, k: number): CostRange => ({ low: r.low * k, expected: r.expected * k, high: r.high * k });
const roundRange = (r: CostRange, digits: number): CostRange => ({ low: round(r.low, digits), expected: round(r.expected, digits), high: round(r.high, digits) });

/** "Rp 1.200": dibulatkan ke Rp 100 terdekat; di bawah Rp 100 ditulis "< Rp 100" (tidak pernah "Rp 0"). */
export function formatIdr(idr: number): string {
  if (!Number.isFinite(idr) || idr < 0) return '—';
  if (idr < 100) return '< Rp 100';
  const rounded = Math.round(idr / 100) * 100;
  // Titik ribuan ditulis manual: tidak bergantung pada data ICU runtime.
  return `Rp ${String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}
