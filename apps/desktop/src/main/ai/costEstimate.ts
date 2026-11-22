import { customPricingFrom, estimateGeneration, type CostEstimate } from '@gerak/ai';
import type { HandlerInput, SettingsData } from '@gerak/ipc-contract';

/** Nama model yang sengaja tidak ada di tabel harga. */
const UNPRICED_MODEL = 'unpriced';

/**
 * Estimasi biaya untuk penyedia aktif. Murni (settings disuntik) agar bisa dites tanpa Electron.
 * Profil kustom memakai harga isian pengguna (bila ada) dan nama modelnya sendiri; tanpa isian harga hasilnya
 * tidak memuat angka uang (UI menampilkan "harga belum diketahui"), bukan Rp 0.
 */
export function estimateForSettings(input: HandlerInput<'ai:estimateCost'>, settings: SettingsData): CostEstimate {
  const { ai } = settings;
  const profile = ai.provider === 'custom' ? ai.profiles.find((p) => p.id === ai.activeProfileId) : undefined;
  const base = {
    brief: input.brief,
    mode: input.quality,
    maxParallel: ai.maxParallel,
    criticMode: input.criticMode ?? settings.ai.criticMode,
    ...(input.durationSec !== undefined ? { durationSec: input.durationSec } : {}),
    ...(input.sceneCount !== undefined ? { sceneCount: input.sceneCount } : {}),
    ...(input.skipStoryboard !== undefined ? { skipStoryboard: input.skipStoryboard } : {}),
  };
  if (profile) {
    const customPricing = customPricingFrom(profile.capabilities);
    return estimateGeneration({ ...base, models: profile.models, ...(customPricing ? { customPricing } : {}) });
  }
  // Gemini: tabel harga & ID model baru ada di T-051. Sampai itu tiba, jangan menagih dengan harga Claude.
  if (ai.provider === 'google') {
    const unpriced = (name: string | undefined) => name ?? UNPRICED_MODEL;
    return estimateGeneration({
      ...base,
      models: { plan: unpriced(ai.models.plan), scene: unpriced(ai.models.scene), edit: unpriced(ai.models.edit), light: unpriced(ai.models.light) },
    });
  }
  return estimateGeneration({ ...base, models: ai.models });
}
