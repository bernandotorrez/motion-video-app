import { z } from 'zod';
import { Id } from '@gerak/scene-spec';

const Aspect = z.enum(['16:9', '9:16', '1:1', '4:5']);

/** Kartu proyek di Beranda. `thumbUrl` memakai protokol `gerak-asset://` (root = id proyek) dan hanya ada bila poster sudah dibuat. */
export const ProjectSummary = z.object({
  id: Id,
  title: z.string(),
  aspect: Aspect,
  durationSec: z.number().nonnegative(),
  themeId: z.string(),
  thumbUrl: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lastOpenedAt: z.string().optional(),
});
export type ProjectSummaryData = z.infer<typeof ProjectSummary>;

export const CreateProjectInput = z.object({
  title: z.string().trim().min(1).max(120),
  brief: z.string().max(4000).optional(),
  language: z.string().min(2).max(10).optional(),
  audience: z.string().max(200).optional(),
  aspect: Aspect,
  themeId: z.string().min(1).max(60),
  fps: z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(60)]).optional(),
});
export type CreateProjectInputData = z.infer<typeof CreateProjectInput>;

export const ProjectSnapshotSummary = z.strictObject({
  id: z.string().min(1),
  createdAt: z.string(),
  sceneCount: z.number().int().min(0),
  label: z.string().optional(),
});
export type ProjectSnapshotSummaryData = z.infer<typeof ProjectSnapshotSummary>;

export const PersonalTemplate = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  aspect: Aspect,
  themeId: z.string(),
  sceneCount: z.number().int().min(0),
  createdAt: z.string(),
});
export type PersonalTemplateData = z.infer<typeof PersonalTemplate>;
