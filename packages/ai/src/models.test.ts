import { describe, expect, it } from 'vitest';
import { CLAUDE_MODELS, claudeModelsFor } from './models';

describe('claudeModelsFor', () => {
  it('Seimbang: Sonnet untuk plan/scene/edit, Haiku untuk light', () => {
    expect(claudeModelsFor('balanced')).toEqual({ plan: 'claude-sonnet-5-5', scene: 'claude-sonnet-5-5', edit: 'claude-sonnet-5-5', light: 'claude-haiku-5-5' });
  });
  it('Hemat: Haiku di semua tahap; Maksimal: Opus hanya untuk scene', () => {
    expect(new Set(Object.values(claudeModelsFor('economy')))).toEqual(new Set([CLAUDE_MODELS.haiku]));
    expect(claudeModelsFor('max').scene).toBe(CLAUDE_MODELS.opus);
    expect(claudeModelsFor('max').plan).toBe(CLAUDE_MODELS.sonnet);
  });
  it('tidak memakai model Fable (kebijakan organisasi)', () => {
    for (const mode of ['balanced', 'economy', 'max'] as const) {
      for (const id of Object.values(claudeModelsFor(mode))) expect(id).not.toMatch(/fable/i);
    }
  });
});
