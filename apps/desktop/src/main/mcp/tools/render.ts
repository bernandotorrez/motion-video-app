import { stat } from 'node:fs/promises';
import { z } from 'zod';
import { RENDER_PRESETS } from '@gerak/ipc-contract';
import type { McpTool } from '../types';
import { fail, isFailure, okJson, openProjectOrFail } from './common';
import { isAppError, renderErrorText } from './renderErrors';

const input = z.object({
  projectId: z.string().min(1).describe('Project id.'),
  preset: z.enum(RENDER_PRESETS).optional().describe('"draft" is fast and small (use it to check), "standard" and "high" are for the final file. Default: the user\'s setting.'),
  stripCode: z.boolean().optional().describe('Export without code elements (needed when they are not approved or the user has no Pro).'),
});

export const renderTool: McpTool<typeof input> = {
  name: 'gerak_render',
  description:
    'Export the whole project to an MP4 in its renders/ folder and return the file path. Takes from seconds to minutes (progress is reported). Check the scenes with gerak_preview_frames first. Only one export per project can run at a time, including exports started in Gerak Studio.',
  input,
  async run({ projectId, preset, stripCode }, { services, signal, progress }) {
    const project = await openProjectOrFail(services, projectId);
    if (isFailure(project)) return project;

    let estimate;
    let jobId: string;
    try {
      estimate = await services.render.estimate({ projectId, ...(preset !== undefined ? { preset } : {}) });
      ({ jobId } = await services.render.start({ projectId, ...(preset !== undefined ? { preset } : {}), ...(stripCode !== undefined ? { stripCode } : {}) }));
    } catch (e) {
      if (isAppError(e)) return fail(renderErrorText(e));
      throw e;
    }

    services.jobs.track(jobId);
    const stopProgress = services.jobs.onProgress(jobId, progress);
    const cancel = () => services.render.cancel(jobId);
    if (signal.aborted) cancel();
    else signal.addEventListener('abort', cancel, { once: true });
    try {
      const outcome = await services.jobs.wait(jobId);
      if (!outcome.ok) return fail(renderErrorText(outcome.error));
      const { path } = outcome.result as { path: string };
      const bytes = (await stat(path).catch(() => undefined))?.size ?? 0;
      return okJson({ path, durationSec: estimate.durationSec, width: estimate.width, height: estimate.height, bytes });
    } finally {
      signal.removeEventListener('abort', cancel);
      stopProgress();
    }
  },
};
