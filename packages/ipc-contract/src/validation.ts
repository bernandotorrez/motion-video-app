import type { z } from 'zod';

/** Ringkas isu validasi Zod menjadi teks pendek untuk `AppError.detail` (tanpa nilai input). */
export function formatIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('; ');
}
