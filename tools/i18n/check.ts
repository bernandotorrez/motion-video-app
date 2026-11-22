import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function flattenKeys(obj: unknown, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof obj !== 'object' || obj === null) return out;
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'string') out[`${prefix}${k}`] = v;
    else Object.assign(out, flattenKeys(v, `${prefix}${k}.`));
  }
  return out;
}

export interface I18nProblem {
  key: string;
  problem: string;
}

/** Membandingkan terjemahan: kunci hilang di salah satu bahasa, atau teks kosong. */
export function compareLocales(id: unknown, en: unknown): I18nProblem[] {
  const a = flattenKeys(id);
  const b = flattenKeys(en);
  const problems: I18nProblem[] = [];
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!(key in a)) problems.push({ key, problem: 'hilang di id.json' });
    else if (!(key in b)) problems.push({ key, problem: 'hilang di en.json' });
    else if (a[key]?.trim() === '' || b[key]?.trim() === '') problem(problems, key, 'teks kosong');
  }
  return problems;
}
const problem = (list: I18nProblem[], key: string, p: string) => list.push({ key, problem: p });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const dir = resolve(root, 'apps/desktop/src/renderer/src/i18n/locales');
  const read = (f: string): unknown => JSON.parse(readFileSync(resolve(dir, f), 'utf8'));
  const problems = compareLocales(read('id.json'), read('en.json'));
  if (problems.length > 0) {
    for (const p of problems) console.error(`i18n: "${p.key}" ${p.problem}`);
    process.exit(1);
  }
  console.log(`i18n:check OK — ${Object.keys(flattenKeys(read('id.json'))).length} kunci sama di id dan en.`);
}
