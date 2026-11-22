import { readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import type { IllustrationCache } from '@gerak/ai';
import { AppError, type UserPropSummaryData } from '@gerak/ipc-contract';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import type { UserLibrary, UserPropEntry } from './userLibrary';

export interface SaveFromAssetDeps {
  projects: { open(id: string): Promise<ProjectDocumentData>; folderOf(id: string): Promise<string> };
  library: UserLibrary;
  /** Cache ilustrasi AI: sumber deskripsi asli untuk aset hasil AI (`ai-<kunci>.svg`). */
  cache: IllustrationCache;
}

export function toSummary(e: UserPropEntry): UserPropSummaryData {
  return { id: e.id, description: e.description, tags: [...new Set([...e.tags.id, ...e.tags.en])], parts: e.parts.map((p) => p.id), source: e.source, createdAt: e.createdAt };
}

/**
 * Menyalin SVG aset proyek ke Pustaka Saya. Path dibaca dari `doc.assets` (bukan dari renderer) dan dipastikan berada di
 * dalam folder proyek. Aset hasil AI membawa deskripsi aslinya lewat cache; SVG impor wajib diberi deskripsi.
 */
export async function saveFromAsset(deps: SaveFromAssetDeps, input: { projectId: string; assetId: string; description?: string | undefined; tags?: readonly string[] | undefined }): Promise<UserPropSummaryData> {
  const doc = await deps.projects.open(input.projectId);
  const ref = doc.assets.find((a) => a.id === input.assetId);
  if (!ref) throw new AppError('NOT_FOUND', 'error.library.assetMissing');
  if (ref.kind !== 'svg') throw new AppError('VALIDATION', 'error.library.notSvg');
  const folder = await deps.projects.folderOf(input.projectId);
  const file = resolve(folder, ref.path);
  const rel = relative(folder, file);
  if (rel.startsWith('..') || isAbsolute(rel)) throw new AppError('FORBIDDEN', 'error.ipc.forbidden');
  let svg: string;
  try {
    svg = await readFile(file, 'utf8');
  } catch {
    throw new AppError('NOT_FOUND', 'error.library.assetMissing');
  }
  const key = /^ai-([0-9a-f]{24})\.svg$/.exec(ref.name ?? '')?.[1];
  const cached = key ? await deps.cache.get(key) : undefined;
  const description = input.description ?? cached?.description;
  if (!description) throw new AppError('VALIDATION', 'error.library.needsDescription');
  const { entry } = await deps.library.save({ svg, description, ...(input.tags ? { tags: input.tags } : {}), source: cached ? 'ai' : 'import', model: cached?.model });
  return toSummary(entry);
}
