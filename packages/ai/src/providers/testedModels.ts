import testedModelsData from '../tested-models.json';
import type { CompatibilityLevel } from './probe';

export interface TestedModelEntry {
  provider: 'anthropic' | 'google' | 'custom';
  modelId: string;
  compatibility: CompatibilityLevel;
  testedAt: string;
  notes?: string;
}

export interface TestedModelsManifest {
  updatedAt: string;
  models: TestedModelEntry[];
}

export const TESTED_MODELS = testedModelsData as TestedModelsManifest;

export function isModelTested(provider: 'anthropic' | 'google' | 'custom', modelId: string): TestedModelEntry | undefined {
  return TESTED_MODELS.models.find((m) => m.provider === provider && m.modelId === modelId);
}
