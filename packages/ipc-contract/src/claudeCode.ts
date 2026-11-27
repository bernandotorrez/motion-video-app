import { z } from 'zod';

/** Status pemasangan skill Claude Code + perintah `claude mcp add` yang ditampilkan di Pengaturan. */
export const ClaudeCodeStatus = z.strictObject({
  state: z.enum(['missing', 'current', 'outdated', 'modified']),
  /** Versi skill terpasang; kosong bila belum terpasang atau berkas tanpa header. */
  version: z.number().int().optional(),
  bundledVersion: z.number().int(),
  /** Jalur tujuan skill (ditentukan main, hanya untuk ditampilkan di dialog konfirmasi). */
  targetPath: z.string(),
  /** `null` bila jalur aplikasi tak bisa dikutip dengan aman (mis. berisi tanda kutip). */
  command: z.string().nullable(),
});
export type ClaudeCodeStatusData = z.infer<typeof ClaudeCodeStatus>;

export const InstallSkillRequest = z.strictObject({
  /** Timpa berkas yang sudah diubah pengguna (isi lama dicadangkan ke SKILL.md.bak). Bawaan: tidak. */
  overwrite: z.boolean().optional(),
});
export const InstallSkillResult = z.strictObject({
  written: z.boolean(),
  reason: z.literal('exists-modified').optional(),
  backupPath: z.string().optional(),
});
export type InstallSkillResultData = z.infer<typeof InstallSkillResult>;
