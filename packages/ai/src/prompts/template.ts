/**
 * Mesin templat prompt: HANYA substitusi `{{jalur.nilai}}`. Tidak ada eval/ekspresi; nilai disisipkan sekali jalan
 * dan tidak dipindai ulang, sehingga teks pengguna yang memuat `{{...}}` tetap harfiah (bukan injeksi templat).
 */
export type PromptValue = string | number | boolean | readonly string[];
export type PromptVars = { readonly [key: string]: PromptValue | PromptVars };

export class PromptError extends Error {
  constructor(message: string, readonly missing: readonly string[] = []) {
    super(message);
    this.name = 'PromptError';
  }
}

const PLACEHOLDER = /\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g;
/** Komentar yang menempati baris sendiri dibuang beserta barisnya; komentar di tengah baris dibuang saja. */
const COMMENT_LINE = /^[ \t]*<!--[\s\S]*?-->[ \t]*\n/gm;
const COMMENT = /<!--[\s\S]*?-->/g;
const stripComments = (t: string) => t.replace(COMMENT_LINE, '').replace(COMMENT, '');

function lookup(vars: PromptVars, path: string): PromptValue | undefined {
  let cur: PromptValue | PromptVars | undefined = vars;
  for (const part of path.split('.')) {
    if (typeof cur !== 'object' || cur === null || Array.isArray(cur)) return undefined;
    cur = (cur as PromptVars)[part];
  }
  if (cur === undefined) return undefined;
  if (typeof cur === 'object' && !Array.isArray(cur)) throw new PromptError(`Placeholder "${path}" menunjuk objek, bukan nilai`);
  return cur as PromptValue;
}

const stringify = (v: PromptValue): string => (Array.isArray(v) ? v.join(', ') : String(v));

/** Nama placeholder unik yang dipakai templat (komentar HTML diabaikan). */
export function placeholdersOf(template: string): string[] {
  return [...new Set([...stripComments(template).matchAll(PLACEHOLDER)].map((m) => m[1]!))];
}

export function renderTemplate(template: string, vars: PromptVars): string {
  const body = stripComments(template);
  const names = placeholdersOf(template);
  const missing = names.filter((n) => lookup(vars, n) === undefined);
  if (missing.length > 0) throw new PromptError(`Placeholder prompt belum terisi: ${missing.join(', ')}`, missing);
  // Satu kali lewat: hasil substitusi tidak dipindai lagi.
  return body.replace(PLACEHOLDER, (_m, name: string) => stringify(lookup(vars, name)!)).replace(/\n{3,}/g, '\n\n').trimEnd();
}

/**
 * Membungkus teks pengguna dalam tag agar model membedakan data dari instruksi. Penutup tag yang sama di dalam
 * teks dinetralkan agar pengguna tidak bisa "keluar" dari pembungkus.
 */
export function fence(tag: string, text: string): string {
  const safe = text.replace(new RegExp(`<(/?)\\s*${tag}\\b`, 'gi'), (m) => `&lt;${m.slice(1)}`);
  return `<${tag}>\n${safe}\n</${tag}>`;
}
