import { describe, expect, it } from 'vitest';
import { checkCodeSource, lintCodeElements } from './codeLint';
import { codePropsRecord } from './elements';
import { createEmptyProject, type ProjectDocumentData } from './index';

const code = (id: string, extra: Record<string, unknown> = {}) => ({
  id, name: id, type: 'code', from: 0, mode: 'svg', a11yLabel: 'Gelombang', transform: { x: 0, y: 0, width: 400, height: 200 },
  source: "return '<circle cx=\"5\" cy=\"5\" r=\"4\"/>';", ...extra,
});
const doc = (elements: unknown[]): ProjectDocumentData => {
  const d = createEmptyProject({ title: 't', aspect: '9:16', themeId: 'flat-2d', id: 'p1', seed: 1, now: new Date('2026-01-01T00:00:00Z') });
  d.scenes.push({ id: 's1', storyboardId: 'sb1', name: 's', recipe: 'object-spotlight', durationInFrames: 120, durationLocked: false, ambient: [], background: { kind: 'solid', color: '#0B1433' }, elements } as never);
  return d;
};
const rules = (d: ProjectDocumentData) => lintCodeElements(d).map((i) => i.rule);

describe('lintCodeElements', () => {
  it('kode valid: tanpa galat', () => {
    expect(lintCodeElements(doc([code('a')]))).toEqual([]);
  });

  it('dua elemen code dalam satu adegan → galat code-per-scene', () => {
    const issues = lintCodeElements(doc([code('a'), code('b')]));
    expect(issues.map((i) => i.rule)).toContain('code-per-scene');
    expect(issues.every((i) => i.severity === 'error')).toBe(true);
  });

  it('sintaks rusak → galat code-syntax dengan baris:kolom', () => {
    const [issue] = lintCodeElements(doc([code('a', { source: 'return <g' })]));
    expect(issue?.rule).toBe('code-syntax');
    expect(issue?.message).toMatch(/1:\d+/);
    expect(issue?.path).toBe('/scenes/0/elements/0/source');
  });

  it.each(['import x from "y"', 'require("fs")', 'fetch("/")', 'new XMLHttpRequest()', 'new WebSocket("x")', 'eval("1")', 'import("x")'])('token terlarang %s → code-forbidden', (src) => {
    expect(rules(doc([code('a', { source: src })]))).toContain(src.startsWith('import x') ? 'code-syntax' : 'code-forbidden');
  });

  it('nama properti biasa yang kebetulan sama (api.fetch, obj.eval) tidak dilarang', () => {
    expect(rules(doc([code('a', { source: 'const o = { fetch: 1, eval: 2 }; return String(o.fetch + o.eval);' })]))).toEqual([]);
  });

  it('tanpa a11yLabel atau tanpa width/height → galat', () => {
    expect(rules(doc([code('a', { a11yLabel: undefined })]))).toContain('code-a11y');
    expect(rules(doc([code('a', { transform: { x: 0, y: 0, width: 400 } })]))).toContain('code-size');
  });

  it('codePropsRecord: token warna di-resolve, nilai lain apa adanya', () => {
    const el = code('a', { props: [{ name: 'color', value: '$accent' }, { name: 'amp', value: 3 }, { name: 'on', value: true }] }) as never;
    expect(codePropsRecord(el, (c) => (c === '$accent' ? '#FF9A52' : c))).toEqual({ color: '#FF9A52', amp: 3, on: true });
  });

  it('checkCodeSource (dipakai dialog sunting): undefined bila aman, pesan bila rusak/terlarang', () => {
    expect(checkCodeSource('return "";')).toBeUndefined();
    expect(checkCodeSource('return <g')).toMatch(/1:\d+/);
    expect(checkCodeSource('fetch("/")')).toContain('fetch');
  });

  it('lint memakai mode ketat seperti runtime: sintaks yang hanya sah di mode longgar ditolak', () => {
    for (const src of ['with (api) { return ""; }', 'return 0755;', 'let interface = 1; return "";']) {
      expect(checkCodeSource(src), src).toBeDefined();
    }
  });
});

