import { z } from 'zod';
import type { PatchError, PatchOp } from '@gerak/scene-spec';

/**
 * Operasi JSON Patch untuk keluaran terstruktur. `value` bebas-bentuk tidak bisa dinyatakan dalam skema ketat structured
 * output, jadi nilainya dikirim sebagai TEKS JSON (`valueJson`, mis. `"120"` atau `"\"#FF9A52\""`) dan didekode di sini.
 */
export const JsonPatchOp = z.strictObject({
  op: z.enum(['add', 'replace', 'remove', 'move', 'copy', 'test']),
  /** Path berbasis ID: `/scenes/@s1/elements/@title/style/size`. */
  path: z.string().min(1).max(300),
  from: z.string().min(1).max(300).optional(),
  valueJson: z.string().max(20_000).optional(),
});
export type JsonPatchOpData = z.infer<typeof JsonPatchOp>;

/** Mendekode `valueJson` menjadi operasi RFC 6902. Mengembalikan pesan galat untuk diumpankan ke repair. */
export function decodePatch(ops: readonly JsonPatchOpData[]): { ok: true; ops: PatchOp[] } | { ok: false; message: string } {
  const out: PatchOp[] = [];
  for (const [i, o] of ops.entries()) {
    if (o.op === 'remove') out.push({ op: 'remove', path: o.path });
    else if (o.op === 'move' || o.op === 'copy') {
      if (!o.from) return { ok: false, message: `Operasi ${i} (${o.op}) memerlukan "from".` };
      out.push({ op: o.op, from: o.from, path: o.path });
    } else {
      if (o.valueJson === undefined) return { ok: false, message: `Operasi ${i} (${o.op}) memerlukan "valueJson".` };
      try {
        out.push({ op: o.op, path: o.path, value: JSON.parse(o.valueJson) as unknown });
      } catch {
        return { ok: false, message: `Operasi ${i}: "valueJson" bukan JSON valid (ingat: string harus diberi tanda kutip di dalam teks JSON).` };
      }
    }
  }
  return { ok: true, ops: out };
}

export const formatPatchError = (e: PatchError): string =>
  `${e.code}${e.opIndex !== undefined ? ` pada operasi ${e.opIndex}` : ''}: ${e.message}${e.issues ? ` — ${e.issues.slice(0, 5).map((i) => `${i.path}: ${i.message}`).join('; ')}` : ''}`;
