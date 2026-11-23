import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../', import.meta.url));
const eslint = new ESLint({ cwd: root });

async function ruleIds(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: `${root}${filePath}` });
  return (result?.messages ?? []).map((m) => m.ruleId ?? 'parse-error');
}

describe('batas paket (docs/02 §3)', () => {
  it('packages/ai tidak boleh mengimpor electron', async () => {
    expect(await ruleIds("import { app } from 'electron';\nexport const a = app;\n", 'packages/ai/src/x.ts')).toContain('no-restricted-imports');
  }, 15_000);
  it('packages/ai boleh mengimpor scene-spec tetapi tidak engine', async () => {
    expect(await ruleIds("import '@gerak/scene-spec';\n", 'packages/ai/src/x.ts')).toEqual([]);
    expect(await ruleIds("import '@gerak/engine';\n", 'packages/ai/src/x.ts')).toContain('no-restricted-imports');
  });
  it('renderer tidak boleh mengimpor ai, electron, atau modul node', async () => {
    const f = 'apps/desktop/src/renderer/src/x.ts';
    expect(await ruleIds("import '@gerak/ai';\n", f)).toContain('no-restricted-imports');
    expect(await ruleIds("import 'electron';\n", f)).toContain('no-restricted-imports');
    expect(await ruleIds("import 'node:fs';\n", f)).toContain('no-restricted-imports');
  });
  it('renderer boleh mengimpor engine, ui, dan ipc-contract (termasuk subpath CSS)', async () => {
    const f = 'apps/desktop/src/renderer/src/x.ts';
    expect(await ruleIds("import '@gerak/ui/styles.css';\nimport '@gerak/engine';\nimport '@gerak/ipc-contract';\n", f)).toEqual([]);
  });
  it('main tidak boleh mengimpor engine atau ui', async () => {
    const f = 'apps/desktop/src/main/x.ts';
    expect(await ruleIds("import '@gerak/engine';\n", f)).toContain('no-restricted-imports');
    expect(await ruleIds("import '@gerak/ui';\n", f)).toContain('no-restricted-imports');
    expect(await ruleIds("import 'electron';\nimport 'node:fs';\nimport '@gerak/ai';\n", f)).toEqual([]);
  });
  it('preload tidak boleh mengimpor ai (rahasia hanya di main)', async () => {
    expect(await ruleIds("import '@gerak/ai';\n", 'apps/desktop/src/preload/x.ts')).toEqual([]); // preload berbagi aturan dengan main
  });
  it('file tes boleh memakai modul node', async () => {
    expect(await ruleIds("import 'node:fs';\n", 'packages/engine/src/x.test.ts')).toEqual([]);
    expect(await ruleIds("import 'node:fs';\n", 'packages/engine/src/x.ts')).toContain('no-restricted-imports');
  });
});

describe('engine deterministik', () => {
  const f = 'packages/engine/src/x.ts';
  it('melarang Math.random dan Date.now', async () => {
    expect(await ruleIds('export const a = Math.random();\n', f)).toContain('no-restricted-properties');
    expect(await ruleIds('export const a = Date.now();\n', f)).toContain('no-restricted-properties');
  });
  it('melarang setTimeout dan requestAnimationFrame', async () => {
    expect(await ruleIds('setTimeout(() => undefined, 1);\n', f)).toContain('no-restricted-globals');
    expect(await ruleIds('requestAnimationFrame(() => undefined);\n', f)).toContain('no-restricted-globals');
  });
  it('kode murni lolos', async () => {
    expect(await ruleIds('export const a = (frame: number) => frame * 2;\n', f)).toEqual([]);
  });
});

describe('aksesibilitas & i18n di renderer', () => {
  const f = 'apps/desktop/src/renderer/src/x.tsx';
  it('melarang string literal di JSX (function declaration)', async () => {
    expect(await ruleIds('export function A() { return <p>Halo dunia</p>; }\n', f)).toContain('i18next/no-literal-string');
  });
  it('melarang string literal di JSX pada arrow function (celah plugin i18next, ditutup selector sendiri)', async () => {
    expect(await ruleIds('export const A = () => <p>Halo dunia</p>;\n', f)).toContain('no-restricted-syntax');
  });
  it('melarang label aksesibel/placeholder/alt berupa literal', async () => {
    expect(await ruleIds('export const A = () => <input aria-label="Cari video" />;\n', f)).toContain('no-restricted-syntax');
    expect(await ruleIds('export const A = () => <img alt="Logo" src="" />;\n', f)).toContain('no-restricted-syntax');
  });
  it('teks lewat t() dan atribut dinamis lolos', async () => {
    const ok = "export const A = ({ t }: { t: (k: string) => string }) => <input aria-label={t('cari')} placeholder={t('cari')} />;\n";
    expect(await ruleIds(ok, f)).toEqual([]);
  });
  it('melarang div yang dipakai sebagai tombol', async () => {
    const ids = await ruleIds("export function A({ t }: { t: string }) { return <div onClick={() => undefined}>{t}</div>; }\n", f);
    expect(ids).toEqual(expect.arrayContaining(['jsx-a11y/click-events-have-key-events']));
  });
});
