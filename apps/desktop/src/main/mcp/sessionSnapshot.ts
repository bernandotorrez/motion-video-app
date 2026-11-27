import type { McpServices } from './types';

const seen = new WeakMap<McpServices, Set<string>>();

/**
 * Satu snapshot per proyek per sesi MCP, tepat sebelum penulisan pertama ke proyek yang SUDAH punya adegan, supaya
 * pengguna bisa memulihkan lewat Studio bila agen merusak sesuatu. Proyek kosong tidak perlu (belum ada yang bisa hilang).
 */
export async function ensureSessionSnapshot(services: McpServices, projectId: string): Promise<void> {
  const set = seen.get(services) ?? new Set<string>();
  seen.set(services, set);
  if (set.has(projectId)) return;
  set.add(projectId);
  const doc = await services.projects.open(projectId);
  if (doc.scenes.length === 0) return;
  await services.projects.createSnapshot(projectId, { label: 'Sebelum perubahan oleh Claude Code' });
}
