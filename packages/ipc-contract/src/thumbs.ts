import { z } from 'zod';
import { ProjectDocument } from '@gerak/scene-spec';

/** Menyegarkan thumbnail adegan dan poster proyek dari dokumen yang sedang diedit (belum tentu sudah tersimpan). */
export const ThumbsRequest = z.strictObject({ projectId: z.string().min(1), doc: ProjectDocument });

export const ThumbsResult = z.strictObject({
  /** Satu URL `gerak-asset://` per adegan (berisi tanda isi sehingga berganti saat adegan berubah). */
  scenes: z.array(z.strictObject({ sceneId: z.string(), url: z.string() })),
  posterUpdated: z.boolean(),
  /** Jumlah adegan yang benar-benar digambar (sisanya dari berkas yang sudah ada). */
  rendered: z.number().int().min(0),
});
export type ThumbsResultData = z.infer<typeof ThumbsResult>;

/** Generator Thumbnail & Cover PNG (`1280x720` & `1080x1920`, T-166). */
export const GenerateCoversRequest = z.strictObject({
  projectId: z.string().min(1),
  doc: ProjectDocument,
  titleOverride: z.string().max(120).optional(),
});

export const GenerateCoversResult = z.strictObject({
  landscapePath: z.string(),
  portraitPath: z.string(),
  sceneId: z.string(),
  frame: z.number().int().min(0),
});
