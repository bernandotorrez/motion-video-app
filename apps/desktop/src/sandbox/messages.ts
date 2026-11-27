import { z } from 'zod';

/** Kontrak pesan CodeHost (induk) ↔ runner sandbox. Skema Zod hanya dipakai di sisi host (runner tetap mandiri tanpa zod). */
const Props = z.record(z.string(), z.union([z.number(), z.string(), z.boolean()]));
const Common = { elementId: z.string().min(1).max(120), sourceHash: z.string().min(1).max(64) };

export const HostToRunnerSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('init'), ...Common, mode: z.enum(['svg', 'canvas']), source: z.string().max(8000) }),
  z.strictObject({
    type: z.literal('frame'), ...Common, seq: z.number().int(), frame: z.number(), t: z.number(), p: z.number(), fps: z.number(),
    w: z.number(), h: z.number(), u: z.number(), seed: z.number(), props: Props,
  }),
  z.strictObject({ type: z.literal('terminate'), elementId: Common.elementId }),
  z.strictObject({ type: z.literal('dispose'), elementId: Common.elementId }),
]);
export type HostToRunner = z.infer<typeof HostToRunnerSchema>;

/** `bitmap` divalidasi terpisah (`instanceof ImageBitmap`) karena bukan nilai JSON. */
export const RunnerToHostSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('ready') }),
  z.strictObject({ type: z.literal('drawn'), ...Common, seq: z.number().int(), svg: z.string().optional(), bitmap: z.unknown().optional() }),
  z.strictObject({ type: z.literal('error'), ...Common, seq: z.number().int(), phase: z.enum(['compile', 'draw', 'determinism', 'timeout']), message: z.string().max(2000) }),
]);
export type RunnerToHost = z.infer<typeof RunnerToHostSchema>;
