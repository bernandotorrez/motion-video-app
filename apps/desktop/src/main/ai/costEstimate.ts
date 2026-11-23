import { customPricingFrom, estimateGeneration, type CostEstimate } from '@gerak/ai';
import type { HandlerInput, SettingsData } from '@gerak/ipc-contract';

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
    return estimateGeneration({ ...base, provider: 'custom', models: profile.models, ...(customPricing ? { customPricing } : {}) });
  }
  return estimateGeneration({ ...base, provider: ai.provider, models: ai.models });
}
