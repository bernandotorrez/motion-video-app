import type { ProjectDocumentData } from './document';
import type { Issue } from './issues';
import { resolveIdPath, splitPointer } from './paths';
import { validateDocument, type ValidationContext } from './validate';

/** Operasi RFC 6902 (dengan satu kelonggaran: `replace` pada kunci objek yang belum ada = `add`). Path boleh berbasis ID (`/scenes/@s1/elements/@title/style/size`) atau indeks. */
export type PatchOp =
  | { op: 'add' | 'replace' | 'test'; path: string; value: unknown }
  | { op: 'remove'; path: string }
  | { op: 'move' | 'copy'; from: string; path: string };

export type PatchErrorCode =
  | 'ID_NOT_FOUND'
  | 'PATH_NOT_FOUND'
  | 'INVALID_OP'
  | 'FORBIDDEN_PATH'
  | 'TEST_FAILED'
  | 'VALIDATION';

export interface PatchError {
  code: PatchErrorCode;
  /** Indeks operasi yang gagal (tidak ada untuk kegagalan validasi akhir). */
  opIndex?: number;
  message: string;
  /** Temuan validasi dokumen hasil patch (hanya untuk code VALIDATION). */
  issues?: Issue[];
}

export type PatchResult =
  | {
      ok: true;
      doc: ProjectDocumentData;
      /** Menerapkan ini pada `doc` mengembalikan dokumen ke keadaan sebelum patch (satu langkah undo). */
      inverse: PatchOp[];
      warnings: Issue[];
    }
  | { ok: false; error: PatchError };

export interface PatchOptions {
  ctx?: ValidationContext;
  /** Path yang tidak boleh diubah patch (default: versi spec dan id dokumen). */
  protectedPaths?: readonly string[];
  /** false = lewati validasi akhir (hanya untuk uji). */
  validate?: boolean;
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Container = Json[] | { [key: string]: Json };

const DEFAULT_PROTECTED = ['/specVersion', '/id'] as const;
const POLLUTION = new Set(['__proto__', 'constructor', 'prototype']);

class PatchFailure extends Error {
  constructor(readonly error: PatchError) {
    super(error.message);
  }
}
const fail = (code: PatchErrorCode, message: string, opIndex?: number): never => {
  throw new PatchFailure({ code, message, ...(opIndex !== undefined ? { opIndex } : {}) });
};

const isContainer = (v: unknown): v is Container => typeof v === 'object' && v !== null;
const INDEX = /^(0|[1-9]\d*)$/;
const clone = <T>(v: T): T => structuredClone(v);

function parentOf(root: Json, tokens: string[], opIndex: number): { parent: Container; key: string } {
  if (tokens.length === 0) return fail('INVALID_OP', 'Operasi pada akar dokumen tidak diizinkan', opIndex);
  let cur: Json = root;
  for (const t of tokens.slice(0, -1)) {
    if (POLLUTION.has(t)) fail('FORBIDDEN_PATH', `Segmen path terlarang: ${t}`, opIndex);
    const next: Json | undefined = Array.isArray(cur) ? cur[Number(t)] : isContainer(cur) ? cur[t] : undefined;
    if (next === undefined) fail('PATH_NOT_FOUND', `Path tidak ada: /${tokens.join('/')}`, opIndex);
    cur = next as Json;
  }
  if (!isContainer(cur)) fail('PATH_NOT_FOUND', `Induk path bukan objek/array: /${tokens.join('/')}`, opIndex);
  const key = tokens[tokens.length - 1]!;
  if (POLLUTION.has(key)) fail('FORBIDDEN_PATH', `Segmen path terlarang: ${key}`, opIndex);
  return { parent: cur as Container, key };
}

const pointerOf = (tokens: string[]) => '/' + tokens.map((t) => t.replace(/~/g, '~0').replace(/\//g, '~1')).join('/');

function getValue(root: Json, tokens: string[], opIndex: number): Json {
  const { parent, key } = parentOf(root, tokens, opIndex);
  const v = Array.isArray(parent) ? (INDEX.test(key) ? parent[Number(key)] : undefined) : (parent as { [k: string]: Json })[key];
  if (v === undefined) return fail('PATH_NOT_FOUND', `Path tidak ada: ${pointerOf(tokens)}`, opIndex);
  return v;
}

/** Menerapkan satu operasi ke `work` (dimutasi) dan mengembalikan operasi pembaliknya. */
function applyOne(work: Json, op: PatchOp, i: number, tokensFor: (p: string) => string[]): PatchOp[] {
  if (op.op === 'move' || op.op === 'copy') {
    const from = tokensFor(op.from);
    const toBefore = tokensFor(op.path);
    const value = clone(getValue(work, from, i));
    const asIndex = (p: string) => splitPointer(p);
    if (op.op === 'move') {
      if (toBefore.length > from.length && from.every((t, k) => toBefore[k] === t)) fail('INVALID_OP', 'move: tujuan berada di dalam sumber', i);
      const undoRemove = applyOne(work, { op: 'remove', path: pointerOf(from) }, i, asIndex);
      // RFC 6902: `path` dievaluasi SETELAH sumber dihapus (selector @id diselesaikan ulang di keadaan itu).
      const to = tokensFor(op.path);
      const undoAdd = applyOne(work, { op: 'add', path: pointerOf(to), value }, i, asIndex);
      return [...undoAdd, ...undoRemove];
    }
    return applyOne(work, { op: 'add', path: pointerOf(toBefore), value }, i, asIndex);
  }

  {
    const tokens = tokensFor(op.path);
    const { parent, key } = parentOf(work, tokens, i);
    const path = pointerOf(tokens);

    if (op.op === 'test') {
      if (JSON.stringify(getValue(work, tokens, i)) !== JSON.stringify(op.value)) fail('TEST_FAILED', `Nilai di ${path} tidak sama dengan yang diharapkan`, i);
      return [];
    }
    if (Array.isArray(parent)) {
      if (op.op === 'add') {
        const at = key === '-' ? parent.length : INDEX.test(key) ? Number(key) : -1;
        if (at < 0 || at > parent.length) fail('PATH_NOT_FOUND', `Indeks array tidak valid: ${path}`, i);
        parent.splice(at, 0, clone((op as { value: Json }).value));
        return [{ op: 'remove', path: pointerOf([...tokens.slice(0, -1), String(at)]) }];
      }
      const at = INDEX.test(key) ? Number(key) : -1;
      if (at < 0 || at >= parent.length) fail('PATH_NOT_FOUND', `Indeks array tidak ada: ${path}`, i);
      const old = parent[at]!;
      if (op.op === 'remove') {
        parent.splice(at, 1);
        return [{ op: 'add', path, value: old }];
      }
      parent[at] = clone((op as { value: Json }).value);
      return [{ op: 'replace', path, value: old }];
    }
    const obj = parent as { [k: string]: Json };
    const had = Object.prototype.hasOwnProperty.call(obj, key);
    const old = obj[key];
    if (op.op === 'remove') {
      if (!had) fail('PATH_NOT_FOUND', `Path tidak ada: ${path}`, i);
      delete obj[key];
      return [{ op: 'add', path, value: old as Json }];
    }
    // `replace` pada kunci objek yang belum ada diperlakukan sebagai `add` (longgar dari RFC 6902): AI sering
    // menulis "replace" untuk properti opsional yang belum diisi. Kesalahan nyata muncul di validasi skema.
    obj[key] = clone((op as { value: Json }).value);
    return had ? [{ op: 'replace', path, value: old as Json }] : [{ op: 'remove', path }];
  }
}

/**
 * Menerapkan patch ke SALINAN dokumen, lalu memvalidasi ulang. Gagal di operasi mana pun (ID tidak ada,
 * path tidak ada, tes gagal) atau gagal validasi → dokumen asli tidak berubah. Setiap operasi diselesaikan
 * terhadap keadaan terkini, sehingga operasi berikutnya boleh merujuk elemen yang baru ditambahkan lewat ID.
 */
export function applyIdPatch(doc: ProjectDocumentData, ops: readonly PatchOp[], options: PatchOptions = {}): PatchResult {
  const protectedPaths = options.protectedPaths ?? DEFAULT_PROTECTED;
  const work = clone(doc) as unknown as Json;
  const inverseSteps: PatchOp[][] = [];
  try {
    ops.forEach((op, i) => {
      const resolve = (p: string): string[] => {
        const r = resolveIdPath(work, p);
        if (!r.ok) return fail(r.error.startsWith('ID tidak ditemukan') ? 'ID_NOT_FOUND' : 'PATH_NOT_FOUND', r.error, i);
        const tokens = splitPointer(r.pointer);
        const pointer = r.pointer;
        if (protectedPaths.some((pp) => pointer === pp || pointer.startsWith(pp + '/'))) fail('FORBIDDEN_PATH', `Path dilindungi: ${pointer}`, i);
        return tokens;
      };
      if (op.op !== 'test' && !['add', 'remove', 'replace', 'move', 'copy'].includes(op.op)) fail('INVALID_OP', `Operasi tidak dikenal: ${String((op as { op: unknown }).op)}`, i);
      inverseSteps.push(applyOne(work, op, i, resolve));
    });
  } catch (e) {
    if (e instanceof PatchFailure) return { ok: false, error: e.error };
    throw e;
  }
  const inverse = inverseSteps.reverse().flat();
  if (options.validate === false) return { ok: true, doc: work as unknown as ProjectDocumentData, inverse, warnings: [] };

  const result = validateDocument(work, options.ctx);
  if (!result.ok) {
    return { ok: false, error: { code: 'VALIDATION', message: `Dokumen hasil patch tidak valid (${result.errors.length} masalah)`, issues: result.errors } };
  }
  return { ok: true, doc: result.doc, inverse, warnings: result.warnings };
}
