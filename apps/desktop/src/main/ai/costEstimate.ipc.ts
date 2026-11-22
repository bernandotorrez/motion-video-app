import { handle } from '../ipc/router';
import { settings } from '../settings/settings.ipc';
import { estimateForSettings } from './costEstimate';

export function registerCostEstimateHandlers(): void {
  handle('ai:estimateCost', (input) => estimateForSettings(input, settings().get()));
}
