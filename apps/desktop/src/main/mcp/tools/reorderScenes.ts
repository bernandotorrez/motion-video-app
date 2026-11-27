import { z } from 'zod';
import { renumberStoryboard } from '../../scenes/persistScene';
import { ensureSessionSnapshot } from '../sessionSnapshot';
import type { McpTool } from '../types';
import { fail, isFailure, okJson, openProjectOrFail } from './common';

const input = z.object({
  projectId: z.string().min(1).describe('Project id.'),
  order: z.array(z.string().min(1)).min(1).max(200).describe('ALL scene ids of the project in the new order (no missing, extra or repeated ids).'),
});

/** Selisih himpunan id (kurang, asing, ganda) sebagai teks; kosong bila `order` persis permutasi dari `ids`. */
function orderProblems(ids: readonly string[], order: readonly string[]): string[] {
  const known = new Set(ids);
  const seen = new Set<string>();
  const dup = order.filter((id) => (seen.has(id) ? true : (seen.add(id), false)));
  const missing = ids.filter((id) => !seen.has(id));
  const unknown = order.filter((id) => !known.has(id));
  return [
    ...(missing.length ? [`missing: ${missing.join(', ')}`] : []),
    ...(unknown.length ? [`unknown: ${[...new Set(unknown)].join(', ')}`] : []),
    ...(dup.length ? [`repeated: ${[...new Set(dup)].join(', ')}`] : []),
  ];
}

export const reorderScenesTool: McpTool<typeof input> = {
  name: 'gerak_reorder_scenes',
  description: 'Change the order of the scenes. `order` must list every scene id of the project exactly once. Nothing else about the scenes changes.',
  input,
  async run({ projectId, order }, { services }) {
    const project = await openProjectOrFail(services, projectId);
    if (isFailure(project)) return project;
    const ids = project.scenes.map((s) => s.id);
    const problems = orderProblems(ids, order);
    if (problems.length > 0) return fail(`"order" must contain exactly the project's scene ids (${ids.join(', ') || 'none'}) once each; ${problems.join('; ')}. Nothing was changed.`);
    if (order.every((id, i) => id === ids[i])) return okJson({ order });

    await ensureSessionSnapshot(services, projectId);
    const fresh = await services.projects.open(projectId);
    if (orderProblems(fresh.scenes.map((s) => s.id), order).length > 0) return fail('The scenes changed (probably in Gerak Studio) while this was prepared. Nothing was changed; read the project again and retry.');
    const byId = new Map(fresh.scenes.map((s) => [s.id, s]));
    fresh.scenes = order.map((id) => byId.get(id)!);
    renumberStoryboard(fresh);
    await services.projects.save(projectId, fresh);
    return okJson({ order });
  },
};
