import { z } from 'zod';
import { AppErrorDataSchema } from './errors';
import { Settings } from './settings';

/** Prefix channel IPC untuk event satu arah main → renderer. */
export { EVENT_CHANNEL_PREFIX } from './names';

export const JobProgress = z.object({
  jobId: z.string(),
  stage: z.string(),
  pct: z.number().min(0).max(100),
  message: z.string().optional(),
});
export const JobDelta = z.object({ jobId: z.string(), kind: z.string(), payload: z.unknown() });
export const JobDone = z.object({ jobId: z.string(), result: z.unknown() });
export const JobError = z.object({ jobId: z.string(), error: AppErrorDataSchema });

export const events = {
  'job:progress': JobProgress,
  'job:delta': JobDelta,
  'job:done': JobDone,
  'job:error': JobError,
  /** Settings berubah (dari jendela mana pun): renderer menyegarkan salinannya. */
  'settings:changed': Settings,
} as const;

export type EventName = keyof typeof events;
export type EventPayload<E extends EventName> = z.output<(typeof events)[E]>;
