import { z } from 'zod';

/** Satu prop di Pustaka Saya, untuk daftar di UI (SVG-nya dibaca main; renderer tidak pernah menerima path). */
export const UserPropSummary = z.strictObject({
  id: z.string().regex(/^user\/[a-z0-9-]+$/),
  description: z.string(),
  tags: z.array(z.string()),
  parts: z.array(z.string()),
  source: z.enum(['ai', 'import']),
  createdAt: z.string(),
});
export type UserPropSummaryData = z.infer<typeof UserPropSummary>;

/** Simpan SVG yang sudah ada di proyek (hasil AI atau impor) ke Pustaka Saya. */
export const SaveFromAssetInput = z.strictObject({
  projectId: z.string().min(1),
  assetId: z.string().min(1),
  /** Wajib untuk SVG impor; untuk hasil AI diambil dari permintaan aslinya bila kosong. */
  description: z.string().trim().min(3).max(300).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
});
