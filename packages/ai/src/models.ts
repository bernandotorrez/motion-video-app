/**
 * SATU-SATUNYA tempat ID model ditulis (CLAUDE.md). Verifikasi dengan `models.list` sebelum merilis.
 * Model Fable tidak dipakai di aplikasi ini (kebijakan organisasi).
 */
export const CLAUDE_MODELS = {
  sonnet: 'claude-sonnet-5-5',
  haiku: 'claude-haiku-5-5',
  opus: 'claude-opus-5-5',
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
