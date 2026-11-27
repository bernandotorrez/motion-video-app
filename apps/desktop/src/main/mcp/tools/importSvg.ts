import { z } from 'zod';
import type { McpTool } from '../types';
import { fail, isFailure, okJson, openProjectOrFail } from './common';

const REASONS: Record<string, string> = {
  'error.asset.unsafeSvg': 'The SVG was rejected as unsafe or broken (scripts, event handlers, foreignObject and external references are not allowed). Remove them and try again.',
  'error.asset.tooLarge': 'The SVG is too large. Simplify it (fewer points, no embedded images) and try again.',
};

const input = z.object({
  projectId: z.string().min(1).describe('Project id.'),
  name: z.string().min(1).max(80).describe('A short descriptive name, e.g. "matahari".'),
  svg: z.string().min(1).max(500_000).describe('The complete SVG markup (<svg xmlns=… viewBox=…>…</svg>). Name parts "part-xxx" to animate them with partMotion.'),
});

export const importSvgTool: McpTool<typeof input> = {
  name: 'gerak_import_svg',
  description:
    'Add an SVG you drew to a project. Returns an assetId to use as `source: { assetId }` on an illustration element in gerak_write_scene. The SVG is sanitized (scripts, event handlers and external references are stripped; broken markup is rejected). Importing the same SVG twice returns the same asset.',
  input,
  async run({ projectId, name, svg }, { services }) {
    const project = await openProjectOrFail(services, projectId);
    if (isFailure(project)) return project;
    const outcome = await services.assets.importBytes(projectId, /\.svg$/i.test(name) ? name : `${name}.svg`, new TextEncoder().encode(svg));
    if (!outcome.ok) return fail(REASONS[outcome.reason] ?? `The SVG could not be imported (${outcome.reason}).`);
    // importBytes hanya menulis berkas; rujukannya harus masuk daftar aset proyek agar adegan bisa merujuknya.
    const fresh = await services.projects.open(projectId);
    if (!fresh.assets.some((a) => a.id === outcome.ref.id)) {
      fresh.assets.push(outcome.ref);
      await services.projects.save(projectId, fresh);
    }
    return okJson({ assetId: outcome.ref.id, path: outcome.ref.path, duplicate: outcome.duplicate });
  },
};
