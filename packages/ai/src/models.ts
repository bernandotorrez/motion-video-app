/**
 * SATU-SATUNYA tempat ID model ditulis (CLAUDE.md). Verifikasi dengan `models.list` sebelum merilis.
 * Model Fable tidak dipakai di aplikasi ini (kebijakan organisasi).
 */
export const CLAUDE_MODELS = {
  sonnet: 'claude-sonnet-5-5',
  haiku: 'claude-haiku-5-5',
  opus: 'claude-opus-5-5',
} as const;

export const GEMINI_MODELS = {
  pro: 'gemini-2.5-pro',
  flash: 'gemini-2.5-flash',
  flashLite: 'gemini-2.5-flash-lite',
} as const;

export type QualityMode = 'balanced' | 'economy' | 'max';
export interface StageModels {
  plan: string;
  scene: string;
  edit: string;
  light: string;
}

/** docs/04 §1.1: Seimbang (default), Hemat, Maksimal. */
export function claudeModelsFor(mode: QualityMode): StageModels {
  switch (mode) {
    case 'economy':
      return { plan: CLAUDE_MODELS.haiku, scene: CLAUDE_MODELS.haiku, edit: CLAUDE_MODELS.haiku, light: CLAUDE_MODELS.haiku };
    case 'max':
      return { plan: CLAUDE_MODELS.sonnet, scene: CLAUDE_MODELS.opus, edit: CLAUDE_MODELS.sonnet, light: CLAUDE_MODELS.haiku };
    case 'balanced':
      return { plan: CLAUDE_MODELS.sonnet, scene: CLAUDE_MODELS.sonnet, edit: CLAUDE_MODELS.sonnet, light: CLAUDE_MODELS.haiku };
  }
}

/** docs/04 §1.2: Gemini default per mode kualitas (dengan fallback ke `models.list` bila tersedia). */
export function geminiModelsFor(mode: QualityMode): StageModels {
  switch (mode) {
    case 'economy':
      return { plan: GEMINI_MODELS.flashLite, scene: GEMINI_MODELS.flashLite, edit: GEMINI_MODELS.flashLite, light: GEMINI_MODELS.flashLite };
    case 'max':
      return { plan: GEMINI_MODELS.pro, scene: GEMINI_MODELS.pro, edit: GEMINI_MODELS.pro, light: GEMINI_MODELS.flash };
    case 'balanced':
      return { plan: GEMINI_MODELS.flash, scene: GEMINI_MODELS.pro, edit: GEMINI_MODELS.flash, light: GEMINI_MODELS.flashLite };
  }
}

/** Pilihan model bawaan per penyedia; profil kustom memakai cadangan Claude bila stage tak mengirim model. */
export function defaultModelsFor(provider: 'anthropic' | 'google' | 'openai-compat' | undefined, mode: QualityMode): StageModels {
  return provider === 'google' ? geminiModelsFor(mode) : claudeModelsFor(mode);
}

/** Daftar statis model bawaan sebagai cadangan ketika `listModels` offline atau belum tersedia. */
export function staticModelsForProvider(provider: 'anthropic' | 'google'): { id: string; displayName: string; contextTokens: number; maxOutputTokens: number }[] {
  if (provider === 'google') {
    return [
      { id: GEMINI_MODELS.pro, displayName: 'Gemini 2.5 Pro', contextTokens: 1_048_576, maxOutputTokens: 65_536 },
      { id: GEMINI_MODELS.flash, displayName: 'Gemini 2.5 Flash', contextTokens: 1_048_576, maxOutputTokens: 65_536 },
      { id: GEMINI_MODELS.flashLite, displayName: 'Gemini 2.5 Flash-Lite', contextTokens: 1_048_576, maxOutputTokens: 65_536 },
    ];
  }
  return [
    { id: CLAUDE_MODELS.sonnet, displayName: 'Claude Sonnet 5.5', contextTokens: 200_000, maxOutputTokens: 64_000 },
    { id: CLAUDE_MODELS.haiku, displayName: 'Claude Haiku 5.5', contextTokens: 200_000, maxOutputTokens: 16_000 },
    { id: CLAUDE_MODELS.opus, displayName: 'Claude Opus 5.5', contextTokens: 200_000, maxOutputTokens: 64_000 },
  ];
}
