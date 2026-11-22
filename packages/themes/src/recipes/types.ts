import type { RECIPE_IDS } from '@gerak/scene-spec';
import type { RecipeContext, SceneParts } from './kit';

export type RecipeId = (typeof RECIPE_IDS)[number];

export interface SlotSpec {
  name: string;
  kind: 'text' | 'prop' | 'number' | 'list';
  required: boolean;
  /** Untuk `list`: batas jumlah item. */
  min?: number;
  max?: number;
  description: string;
}

export interface RecipeDefinition<S = unknown> {
  id: RecipeId;
  title: string;
  /** Slot yang diisi AI (docs/10 §2). */
  slots: readonly SlotSpec[];
  /** Kamera default (teks untuk prompt). */
  cameraNote: string;
  build(slots: S, ctx: RecipeContext): SceneParts;
}
