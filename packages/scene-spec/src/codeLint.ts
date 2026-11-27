import { parse, type Node } from 'acorn';
import type { ProjectDocumentData } from './document';
import type { CodeElementData, SceneElementData } from './elements';
import { makeIssue, type Issue } from './issues';

/** Global yang sia-sia (diblokir sandbox) atau berbahaya bila dipanggil: ditolak sejak validasi agar REPAIR memperbaikinya. */
const FORBIDDEN_CALLS = new Set(['require', 'fetch', 'eval', 'importScripts']);
const FORBIDDEN_CONSTRUCTORS = new Set(['XMLHttpRequest', 'WebSocket', 'EventSource', 'Worker', 'Function']);

type Located = { line: number; column: number };
const errorMessage = (e: unknown): string => {
  const loc = (e as { loc?: Located }).loc;
  const msg = e instanceof Error ? e.message.replace(/\s*\(\d+:\d+\)$/, '') : String(e);
  // Baris pertama sumber = baris 2 pembungkus `(function(api){` → dikurangi satu.
  return loc ? `${loc.line - 1}:${loc.column + 1} ${msg}` : msg;
};

/** Penelusuran AST sederhana (tanpa dependensi walker). */
function* nodes(n: unknown): Generator<Node> {
  if (!n || typeof n !== 'object') return;
  if (typeof (n as Node).type === 'string') yield n as Node;
  for (const v of Object.values(n as Record<string, unknown>)) {
    if (Array.isArray(v)) for (const x of v) yield* nodes(x);
    else if (v && typeof v === 'object' && typeof (v as Node).type === 'string') yield* nodes(v);
  }
}

const calleeName = (callee: unknown): string | undefined => {
  const c = callee as { type?: string; name?: string };
  return c?.type === 'Identifier' ? c.name : undefined;
};

/** Pelanggaran pertama pada sumber, atau undefined bila aman. */
function checkSource(source: string): { rule: 'code-syntax' | 'code-forbidden'; message: string } | undefined {
  let ast: Node;
  try {
    // Mode ketat seperti runtime (`"use strict"` di compileDraw), supaya `with`, oktal lama, dll. tertangkap di sini.
    ast = parse(`(function(api){"use strict";\n${source}\n})`, { ecmaVersion: 2022, sourceType: 'script' });
  } catch (e) {
    return { rule: 'code-syntax', message: `Kode tidak valid: ${errorMessage(e)}. Perbaiki sintaks JavaScript (badan fungsi draw).` };
  }
  for (const n of nodes(ast)) {
    if (n.type === 'ImportExpression') return { rule: 'code-forbidden', message: 'import() tidak tersedia di sandbox; tulis semua kode di dalam elemen.' };
    if (n.type === 'CallExpression') {
      const name = calleeName((n as unknown as { callee: unknown }).callee);
      if (name && FORBIDDEN_CALLS.has(name)) return { rule: 'code-forbidden', message: `${name}() tidak tersedia di sandbox (tanpa jaringan/modul/eval).` };
    }
    if (n.type === 'NewExpression') {
      const name = calleeName((n as unknown as { callee: unknown }).callee);
      if (name && FORBIDDEN_CONSTRUCTORS.has(name)) return { rule: 'code-forbidden', message: `new ${name}() tidak tersedia di sandbox.` };
    }
  }
  return undefined;
}

/** Pesan masalah sumber (sintaks/token terlarang) atau undefined bila aman — dipakai dialog sunting kode di Studio. */
export function checkCodeSource(source: string): string | undefined {
  return checkSource(source)?.message;
}

/** Aturan elemen `code` (error, masuk REPAIR): satu per adegan, ukuran, a11yLabel, sintaks, dan token terlarang. */
export function lintCodeElements(doc: ProjectDocumentData): Issue[] {
  const issues: Issue[] = [];
  const err = (rule: string, path: string, message: string) => issues.push(makeIssue(doc, 'error', rule, path, message));
  doc.scenes.forEach((scene, s) => {
    const codes: { el: CodeElementData; pointer: string }[] = [];
    const visit = (els: readonly SceneElementData[], base: string) =>
      els.forEach((el, i) => {
        const pointer = `${base}/${i}`;
        if (el.type === 'code') codes.push({ el, pointer });
        if (el.type === 'group') visit(el.children, `${pointer}/children`);
      });
    visit(scene.elements, `/scenes/${s}/elements`);
    if (codes.length > 1) err('code-per-scene', codes[1]!.pointer, `Adegan berisi ${codes.length} elemen code; maksimal satu per adegan.`);
    for (const { el, pointer } of codes) {
      if (!el.a11yLabel?.trim()) err('code-a11y', `${pointer}/a11yLabel`, 'Elemen code wajib punya a11yLabel yang menjelaskan visualnya.');
      if (!((el.transform.width ?? 0) > 0 && (el.transform.height ?? 0) > 0)) err('code-size', `${pointer}/transform`, 'Elemen code wajib punya transform.width dan transform.height > 0.');
      const bad = checkSource(el.source);
      if (bad) err(bad.rule, `${pointer}/source`, bad.message);
    }
  });
  return issues;
}
