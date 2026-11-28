import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { installSkill, skillStatus, skillTargetPath, skillVersion, type SkillFs } from './skill';

const HOME = '/home/aku';
const TARGET = '/home/aku/.claude/skills/gerak/SKILL.md';
const BACKUP = '/home/aku/.claude/skills/gerak/SKILL.md.bak';
const withVersion = (n: number, body = 'isi') => `---\nname: gerak\n---\n<!-- gerak-skill-version: ${n} -->\n${body}\n`;
const BUNDLED = withVersion(2, 'versi baru');

function fakeFs(initial: Record<string, string> = {}) {
  const files = new Map(Object.entries(initial));
  const dirs: string[] = [];
  const fs: SkillFs = {
    read: (p) => files.get(p),
    write: (p, t) => void files.set(p, t),
    mkdirp: (d) => void dirs.push(d),
  };
  return { fs, files, dirs };
}

describe('skillTargetPath / skillVersion', () => {
  it('jalur tujuan tetap di bawah home', () => {
    expect(skillTargetPath(HOME)).toBe(TARGET);
  });
  it('membaca versi bilangan bulat dari header; tanpa header → undefined', () => {
    expect(skillVersion(withVersion(7))).toBe(7);
    expect(skillVersion('# tanpa header')).toBeUndefined();
    expect(skillVersion('<!-- gerak-skill-version: abc -->')).toBeUndefined();
  });
});

describe('skillStatus', () => {
  it('missing / current / outdated / modified', () => {
    expect(skillStatus(fakeFs().fs, HOME, BUNDLED)).toMatchObject({ installed: false, version: undefined, bundledVersion: 2, state: 'missing' });
    expect(skillStatus(fakeFs({ [TARGET]: BUNDLED }).fs, HOME, BUNDLED)).toMatchObject({ installed: true, version: 2, state: 'current' });
    expect(skillStatus(fakeFs({ [TARGET]: withVersion(1) }).fs, HOME, BUNDLED)).toMatchObject({ installed: true, version: 1, state: 'outdated' });
    expect(skillStatus(fakeFs({ [TARGET]: withVersion(2, 'diubah pengguna') }).fs, HOME, BUNDLED).state).toBe('modified');
    expect(skillStatus(fakeFs({ [TARGET]: withVersion(3, 'lebih baru') }).fs, HOME, BUNDLED).state).toBe('modified');
    expect(skillStatus(fakeFs({ [TARGET]: '# tulisan sendiri tanpa header' }).fs, HOME, BUNDLED).state).toBe('modified');
  });
});

describe('installSkill', () => {
  it('missing → menulis berkas dan membuat folder; tanpa cadangan', () => {
    const t = fakeFs();
    expect(installSkill(t.fs, HOME, BUNDLED, { overwrite: false })).toEqual({ written: true });
    expect(t.files.get(TARGET)).toBe(BUNDLED);
    expect(t.dirs).toContain('/home/aku/.claude/skills/gerak');
    expect(t.files.has(BACKUP)).toBe(false);
  });

  it('outdated → tertimpa tanpa perlu overwrite, isi lama disimpan di SKILL.md.bak', () => {
    const old = withVersion(1, 'lama, mungkin diubah pengguna');
    const t = fakeFs({ [TARGET]: old });
    expect(installSkill(t.fs, HOME, BUNDLED, { overwrite: false })).toEqual({ written: true, backupPath: BACKUP });
    expect(t.files.get(TARGET)).toBe(BUNDLED);
    expect(t.files.get(BACKUP)).toBe(old);
  });

  it('modified tanpa overwrite → tidak menulis apa pun (Review Focus 5)', () => {
    const mine = withVersion(2, 'ubahan saya');
    const t = fakeFs({ [TARGET]: mine });
    expect(installSkill(t.fs, HOME, BUNDLED, { overwrite: false })).toEqual({ written: false, reason: 'exists-modified' });
    expect(t.files.get(TARGET)).toBe(mine);
    expect(t.files.has(BACKUP)).toBe(false);
  });

  it('modified dengan overwrite: true → tertulis dan ubahan pengguna tersimpan di .bak', () => {
    const mine = withVersion(2, 'ubahan saya');
    const t = fakeFs({ [TARGET]: mine });
    expect(installSkill(t.fs, HOME, BUNDLED, { overwrite: true })).toEqual({ written: true, backupPath: BACKUP });
    expect(t.files.get(TARGET)).toBe(BUNDLED);
    expect(t.files.get(BACKUP)).toBe(mine);
  });

  it('berkas yang sama persis tidak ditulis ulang dan tidak membuat cadangan (juga dengan overwrite)', () => {
    for (const overwrite of [false, true]) {
      const t = fakeFs({ [TARGET]: BUNDLED });
      expect(installSkill(t.fs, HOME, BUNDLED, { overwrite })).toEqual({ written: false });
      expect(t.files.has(BACKUP)).toBe(false);
    }
  });

  it('menyalin berkas references/*.md bersama SKILL.md ke ~/.claude/skills/gerak/references/', () => {
    const t = fakeFs();
    const res = installSkill(t.fs, HOME, BUNDLED, {
      overwrite: false,
      references: { 'styles-playbook.md': '# Styles', 'svg-artbook.md': '# SVG' },
    });
    expect(res.written).toBe(true);
    expect(t.files.get('/home/aku/.claude/skills/gerak/references/styles-playbook.md')).toBe('# Styles');
    expect(t.files.get('/home/aku/.claude/skills/gerak/references/svg-artbook.md')).toBe('# SVG');
  });
});

describe('SKILL.md yang dibundel', () => {
  const text = readFileSync(new URL('./SKILL.md', import.meta.url), 'utf8');
  it('berformat skill (front matter name: gerak) dan punya header versi bilangan bulat', () => {
    expect(text.startsWith('---\n')).toBe(true);
    expect(text).toMatch(/^name: gerak$/m);
    expect(text).toMatch(/^description: .+/m);
    expect(skillVersion(text)).toBeGreaterThanOrEqual(3);
  });
  it('memerintahkan alur lewat alat yang ada, memuat referensi, dan melarang menjanjikan voiceover sebelum cek', () => {
    for (const tool of [
      'gerak_guide',
      'gerak_create_project',
      'gerak_search_library',
      'gerak_import_svg',
      'gerak_apply_recipe',
      'gerak_write_scene',
      'gerak_preview_frames',
      'gerak_edit_scene',
      'gerak_audio',
      'gerak_render',
    ]) {
      expect(text, tool).toContain(tool);
    }
    for (const ref of ['styles-playbook.md', 'svg-artbook.md', 'code-mechanisms.md', 'visual-qa.md']) {
      expect(text, ref).toContain(ref);
      const refText = readFileSync(new URL(`./references/${ref}`, import.meta.url), 'utf8');
      expect(refText.length, ref).toBeGreaterThan(400);
    }
    expect(text).toMatch(/voice|suara|narasi audio/i);
    expect(text).toMatch(/never promise|jangan menjanjikan|do not promise/i);
  });
});
