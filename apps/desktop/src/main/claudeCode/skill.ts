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

export const skillDirPath = (home: string): string => join(home, '.claude', 'skills', 'gerak');
export const skillTargetPath = (home: string): string => join(skillDirPath(home), 'SKILL.md');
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
 * Menulis skill (`SKILL.md` + berkas `references/*.md` bila diberikan) ke jalur tetap `~/.claude/skills/gerak/`.
 * Berkas `SKILL.md` berbeda yang ditimpa selalu dicadangkan dulu ke `SKILL.md.bak`; isi `modified` tidak pernah
 * ditimpa tanpa `overwrite`.
 */
export function installSkill(
  fs: SkillFs,
  home: string,
  bundled: string,
  opts: { overwrite: boolean; references?: Readonly<Record<string, string>> },
): InstallResult {
  const { state } = skillStatus(fs, home, bundled);
  if (state === 'modified' && !opts.overwrite) return { written: false, reason: 'exists-modified' };

  const target = skillTargetPath(home);
  let wroteAny = false;
  let backupPath: string | undefined;

  if (state !== 'current') {
    const existing = fs.read(target);
    fs.mkdirp(dirname(target));
    if (existing !== undefined) {
      backupPath = backupPathOf(home);
      fs.write(backupPath, existing);
    }
    fs.write(target, bundled);
    wroteAny = true;
  }

  if (opts.references) {
    const refDir = join(skillDirPath(home), 'references');
    for (const [name, content] of Object.entries(opts.references)) {
      const refPath = join(refDir, name);
      if (fs.read(refPath) !== content) {
        fs.mkdirp(dirname(refPath));
        fs.write(refPath, content);
        wroteAny = true;
      }
    }
  }

  return { written: wroteAny, ...(backupPath ? { backupPath } : {}) };
}
