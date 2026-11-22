import type { z } from 'zod';
import { ELEMENT_TYPES } from './elements';
import { toIdPath, toPointer } from './paths';

export type Severity = 'error' | 'warning';

/** Usulan perbaikan otomatis berbentuk operasi patch (path indeks) yang bisa diterapkan langsung. */
export interface SuggestedFix {
  op: 'replace' | 'remove';
  path: string;
  value?: unknown;
}

/**
 * Satu temuan validasi, dalam bentuk yang ramah LLM (dipakai prompt REPAIR) maupun UI:
 * path indeks DAN path berbasis ID, pesan, dan daftar nilai yang diizinkan bila ada.
 */
export interface Issue {
  severity: Severity;
  rule: string;
  /** JSON Pointer berbasis indeks, mis. `/scenes/0/elements/2/style/size`. */
  path: string;
  /** JSON Pointer berbasis ID, mis. `/scenes/@s1/elements/@title/style/size`. */
  idPath: string;
  message: string;
  allowed?: string[];
  fix?: SuggestedFix;
}

export function makeIssue(
  doc: unknown,
  severity: Severity,
  rule: string,
  path: string,
  message: string,
  extra: { allowed?: string[]; fix?: SuggestedFix } = {},
): Issue {
  const issue: Issue = { severity, rule, path, idPath: toIdPath(doc, path), message };
  if (extra.allowed) issue.allowed = extra.allowed;
  if (extra.fix) issue.fix = extra.fix;
  return issue;
}

const DISCRIMINATOR_VALUES: Record<string, readonly string[]> = {
  type: ELEMENT_TYPES,
  kind: ['solid', 'gradient', 'pattern', 'texture', 'image'],
};

function collectValues(issue: z.core.$ZodIssue): string[] {
  if ('values' in issue && Array.isArray(issue.values)) return issue.values.map(String);
  if (issue.code === 'invalid_union' && 'errors' in issue) {
    return (issue.errors as z.core.$ZodIssue[][]).flatMap((branch) => branch.flatMap(collectValues));
  }
  return [];
}

/** Mengubah error Zod menjadi `Issue[]` dengan path indeks + ID dan nilai yang diizinkan. */
export function issuesFromZod(error: z.ZodError, doc: unknown): Issue[] {
  return error.issues.map((issue) => {
    const path = toPointer(issue.path);
    let allowed = [...new Set(collectValues(issue))].slice(0, 40);
    const discriminator = 'discriminator' in issue ? String(issue.discriminator) : undefined;
    if (discriminator && DISCRIMINATOR_VALUES[discriminator]) allowed = [...DISCRIMINATOR_VALUES[discriminator]!];
    const message =
      issue.code === 'unrecognized_keys' && 'keys' in issue
        ? `Properti tidak dikenal: ${(issue.keys as string[]).join(', ')} (hapus atau ganti dengan properti yang valid)`
        : issue.message;
    return makeIssue(doc, 'error', `schema/${issue.code}`, path, message, allowed.length > 0 ? { allowed } : {});
  });
}

/** Teks ringkas untuk prompt REPAIR / pesan ke AI. */
export function formatIssuesForLLM(issues: readonly Issue[]): string {
  return issues
    .map((i) => {
      const hint = i.allowed && i.allowed.length > 0 ? ` (pilihan: ${i.allowed.join(' | ')})` : '';
      return `- [${i.severity}] ${i.idPath || '/'}: ${i.message}${hint}`;
    })
    .join('\n');
}
