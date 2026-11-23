import { database } from '../db/db.ipc';
import { handle } from '../ipc/router';
import { createBrandKitService, type BrandKitService } from './brandKitService';

let cached: BrandKitService | undefined;

export function brandKitService(): BrandKitService {
  if (!cached) cached = createBrandKitService(database().db);
  return cached;
}

export function registerBrandKitHandlers(): void {
  handle('brandKit:list', () => ({ kits: brandKitService().list() }));
  handle('brandKit:save', (input) => ({ kit: brandKitService().save(input) }));
  handle('brandKit:delete', ({ id }) => ({ ok: brandKitService().remove(id) }));
}
