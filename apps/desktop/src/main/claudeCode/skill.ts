import { dirname, join } from 'node:path';

/** Akses berkas yang disuntikkan agar logika pemasang bisa diuji tanpa disk (implementasi nyata di claudeCode.ipc.ts). */
export interface SkillFs {
  read(path: string): string | undefined;
  write(path: string, text: string): void;
  mkdirp(dir: string): void;
}

export type SkillState = 'missing' | 'current' | 'outdated' | 'modified';

export interface SkillStatus {
  installed: boolean;
  version: number | undefined;
  bundledVersion: number;
  state: SkillState;
}

const VERSION = /gerak-skill-version:\s*(\d+)\b/;

export const skillTargetPath = (home: string): string => join(home, '.claude', 'skills', 'gerak', 'SKILL.md');
const backupPathOf = (home: string): string => `${skillTargetPath(home)}.bak`;

/** Versi dari header (komentar HTML di awal berkas). Hanya 1 KB pertama dibaca: isi lain tak boleh menipu pembaca. */
export function skillVersion(text: string): number | undefined {
  const m = VERSION.exec(text.slice(0, 1024));
  return m ? Number(m[1]) : undefined;
}

export function skillStatus(fs: SkillFs, home: string, bundled: string): SkillStatus {
  const bundledVersion = skillVersion(bundled);
  if (bundledVersion === undefined) throw new Error('SKILL.md yang dibundel tidak punya header gerak-skill-version');
  const text = fs.read(skillTargetPath(home));
  if (text === undefined) return { installed: false, version: undefined, bundledVersion, state: 'missing' };
  const version = skillVersion(text);
  if (text === bundled) return { installed: true, version, bundledVersion, state: 'current' };
  // Lebih lama menurut header → pembaruan biasa; versi sama/lebih baru/tanpa header tetapi isi berbeda → diubah pengguna.
  const state: SkillState = version !== undefined && version < bundledVersion ? 'outdated' : 'modified';
  return { installed: true, version, bundledVersion, state };
}

export interface InstallResult {
  written: boolean;
  reason?: 'exists-modified';
  backupPath?: string;
}

/**
 * Menulis skill ke jalur tetap di bawah home. Berkas berbeda yang ditimpa selalu dicadangkan dulu ke `SKILL.md.bak`
 * (versi lama bisa saja sudah disunting pengguna); isi `modified` tidak pernah ditimpa tanpa `overwrite`.
 */
export function installSkill(fs: SkillFs, home: string, bundled: string, opts: { overwrite: boolean }): InstallResult {
  const { state } = skillStatus(fs, home, bundled);
  if (state === 'current') return { written: false };
  if (state === 'modified' && !opts.overwrite) return { written: false, reason: 'exists-modified' };
  const target = skillTargetPath(home);
  const existing = fs.read(target);
  fs.mkdirp(dirname(target));
  let backupPath: string | undefined;
  if (existing !== undefined) {
    backupPath = backupPathOf(home);
    fs.write(backupPath, existing);
  }
  fs.write(target, bundled);
  return { written: true, ...(backupPath ? { backupPath } : {}) };
}
