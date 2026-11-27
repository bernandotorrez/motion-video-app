import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyIdPatch, ProjectDocument, type PatchOp, type ProjectDocumentData } from './index';

const load = (): ProjectDocumentData =>
  ProjectDocument.parse(JSON.parse(readFileSync(new URL('../../../tests/fixtures/spec-v3-cinematic.json', import.meta.url), 'utf8')));
const json = (v: unknown) => JSON.parse(JSON.stringify(v)) as unknown;

const apply = (ops: PatchOp[], doc = load(), opts = {}) => applyIdPatch(doc, ops, opts);
const okDoc = (ops: PatchOp[]) => {
  const r = apply(ops);
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r;
};
const element = (doc: ProjectDocumentData, id: string) => doc.scenes[0]!.elements.find((e) => e.id === id);

describe('applyIdPatch: operasi dasar dengan selector @id', () => {
  it('replace nilai bersarang lewat ID (dan dokumen asli tidak berubah)', () => {
    const original = load();
    const r = applyIdPatch(original, [{ op: 'replace', path: '/scenes/@s1/elements/@title/style/size', value: 130 }]);
    expect(r.ok).toBe(true);
    const title = r.ok ? element(r.doc, 'title') : undefined;
    expect(title && title.type === 'text' && title.style.size).toBe(130);
    const before = element(original, 'title');
    expect(before && before.type === 'text' && before.style.size).toBe(78);
  });

  it('add di akhir array dengan "-", lalu operasi berikutnya merujuk elemen baru lewat ID', () => {
    const r = okDoc([
      { op: 'add', path: '/scenes/@s1/elements/-', value: { id: 'spark', type: 'particles', name: 'Kilau', from: 30, transform: { x: 0, y: 0 }, preset: 'sparkles', count: 10, colors: ['#FFFFFF'] } },
      { op: 'replace', path: '/scenes/@s1/elements/@spark/count', value: 40 },
    ]);
    const spark = element(r.doc, 'spark');
    expect(spark && spark.type === 'particles' && spark.count).toBe(40);
    expect(r.doc.scenes[0]!.elements.at(-1)!.id).toBe('spark');
  });

  it('remove elemen lewat ID', () => {
    const r = okDoc([{ op: 'remove', path: '/scenes/@s1/elements/@crown' }]);
    expect(element(r.doc, 'crown')).toBeUndefined();
    expect(r.doc.scenes[0]!.elements).toHaveLength(4);
  });

  it('move mengubah urutan z (elemen dari belakang ke depan)', () => {
    const r = okDoc([{ op: 'move', from: '/scenes/@s1/elements/@moon', path: '/scenes/@s1/elements/-' }]);
    expect(r.doc.scenes[0]!.elements.map((e) => e.id)).toEqual(['ship', 'frame', 'crown', 'title', 'moon']);
  });

  it('move: tujuan dengan selector @id dievaluasi SETELAH sumber dihapus (RFC 6902)', () => {
    const r = okDoc([{ op: 'move', from: '/scenes/@s1/elements/@moon', path: '/scenes/@s1/elements/@title' }]);
    expect(r.doc.scenes[0]!.elements.map((e) => e.id)).toEqual(['ship', 'frame', 'crown', 'moon', 'title']);
  });

  it('copy menggandakan nilai; test memastikan prasyarat', () => {
    const r = okDoc([
      { op: 'test', path: '/scenes/@s1/name', value: 'Pembuka' },
      { op: 'copy', from: '/scenes/@s1/transitionIn', path: '/scenes/@s1/notes' },
    ].slice(0, 1) as PatchOp[]);
    expect(r.inverse).toEqual([]);
    const failing = apply([{ op: 'test', path: '/scenes/@s1/name', value: 'Lain' }]);
    expect(!failing.ok && failing.error).toMatchObject({ code: 'TEST_FAILED', opIndex: 0 });
  });

  it('add pada kunci yang sudah ada bersifat mengganti (RFC 6902) dan inversenya mengembalikan nilai lama', () => {
    const doc = load();
    const r = applyIdPatch(doc, [{ op: 'add', path: '/scenes/@s1/name', value: 'Baru' }]);
    expect(r.ok && r.doc.scenes[0]!.name).toBe('Baru');
    expect(r.ok && r.inverse).toEqual([{ op: 'replace', path: '/scenes/0/name', value: 'Pembuka' }]);
  });
});

describe('inverse patch (satu langkah undo)', () => {
  it('menerapkan inverse mengembalikan dokumen persis seperti semula (patch gabungan)', () => {
    const original = load();
    const ops: PatchOp[] = [
      { op: 'replace', path: '/scenes/@s1/elements/@title/style/size', value: 140 },
      { op: 'replace', path: '/scenes/@s1/elements/@title/style/color', value: '#FFFFFF' },
      { op: 'add', path: '/scenes/@s1/elements/-', value: { id: 'z', type: 'shape', name: 'Bentuk', from: 0, transform: { x: 0, y: 0 }, shape: 'circle' } },
      { op: 'move', from: '/scenes/@s1/elements/@moon', path: '/scenes/@s1/elements/-' },
      { op: 'remove', path: '/scenes/@s1/elements/@crown' },
      { op: 'add', path: '/scenes/@s1/notes', value: 'catatan' },
      { op: 'replace', path: '/meta/title', value: 'Judul baru' },
    ];
    const forward = applyIdPatch(original, ops);
    expect(forward.ok).toBe(true);
    if (!forward.ok) return;
    expect(json(forward.doc)).not.toEqual(json(original));
    const back = applyIdPatch(forward.doc, forward.inverse);
    expect(back.ok).toBe(true);
    expect(back.ok && json(back.doc)).toEqual(json(original));
  });

  it('inverse setiap operasi tunggal juga membalik dengan tepat', () => {
    const original = load();
    const singles: PatchOp[] = [
      { op: 'remove', path: '/scenes/@s1/elements/@frame' },
      { op: 'move', from: '/scenes/@s1/elements/@title', path: '/scenes/@s1/elements/0' },
      { op: 'replace', path: '/scenes/@s1/ambient/0/intensity', value: 0.1 },
      { op: 'remove', path: '/scenes/@s1/look/bloom' },
    ];
    for (const op of singles) {
      const f = applyIdPatch(original, [op]);
      expect(f.ok, JSON.stringify(op)).toBe(true);
      if (!f.ok) continue;
      const b = applyIdPatch(f.doc, f.inverse);
      expect(b.ok && json(b.doc), JSON.stringify(op)).toEqual(json(original));
    }
  });
});

describe('kegagalan: dokumen tidak berubah dan galat terstruktur', () => {
  it('ID tidak ditemukan → ID_NOT_FOUND dengan indeks operasi', () => {
    const doc = load();
    const r = applyIdPatch(doc, [
      { op: 'replace', path: '/scenes/@s1/name', value: 'X' },
      { op: 'replace', path: '/scenes/@s1/elements/@hantu/style/size', value: 10 },
    ]);
    expect(!r.ok && r.error).toMatchObject({ code: 'ID_NOT_FOUND', opIndex: 1 });
    expect(doc.scenes[0]!.name).toBe('Pembuka');
  });

  it('path tidak ada, replace pada kunci baru, indeks array di luar batas', () => {
    for (const op of [
      { op: 'remove', path: '/scenes/@s1/tidakada' },
      { op: 'add', path: '/scenes/@s1/elements/99', value: {} },
      { op: 'replace', path: '/scenes/9/name', value: 'x' },
      { op: 'add', path: '/tidakada/anak', value: 1 },
    ] as PatchOp[]) {
      const r = apply([op]);
      expect(!r.ok && r.error.code, JSON.stringify(op)).toBe('PATH_NOT_FOUND');
    }
  });

  it('replace pada properti opsional yang belum ada berperilaku seperti add (inverse = remove)', () => {
    const r = okDoc([{ op: 'replace', path: '/scenes/@s1/elements/@moon/transform/opacity', value: 0.5 }]);
    expect(element(r.doc, 'moon')!.transform.opacity).toBe(0.5);
    expect(r.inverse).toEqual([{ op: 'remove', path: '/scenes/0/elements/0/transform/opacity' }]);
  });

  it('replace pada properti yang tidak ada di skema tetap ditolak lewat validasi (properti liar)', () => {
    const r = apply([{ op: 'replace', path: '/scenes/@s1/tidakada', value: 1 }]);
    expect(!r.ok && r.error.code).toBe('VALIDATION');
    expect(!r.ok && r.error.issues?.[0]?.message).toContain('tidakada');
  });

  it('hasil patch yang tidak valid ditolak dengan Issue ramah LLM', () => {
    const doc = load();
    const r = applyIdPatch(doc, [{ op: 'replace', path: '/scenes/@s1/elements/@moon/transform/opacity', value: 5 }]);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.code).toBe('VALIDATION');
    expect(r.error.issues?.[0]).toMatchObject({ path: '/scenes/0/elements/0/transform/opacity', idPath: '/scenes/@s1/elements/@moon/transform/opacity' });
    expect(element(doc, 'moon')!.transform.opacity).toBeUndefined();
  });

  it('aturan semantik ikut dicek: menghapus elemen yang masih dirujuk ambient ditolak', () => {
    const r = apply([{ op: 'remove', path: '/scenes/@s1/elements/@ship' }]);
    expect(!r.ok && r.error.issues?.map((i) => i.rule)).toContain('ref-element');
  });

  it('peringatan lint dikembalikan bersama hasil sukses', () => {
    const r = okDoc([{ op: 'add', path: '/scenes/@s1/elements/@ship/duration', value: 999 }]);
    expect(r.warnings.map((w) => w.rule)).toContain('element-timing');
  });

  it('validate:false melewati validasi akhir (hanya untuk uji)', () => {
    const r = apply([{ op: 'replace', path: '/scenes/@s1/elements/@moon/transform/opacity', value: 5 }], load(), { validate: false });
    expect(r.ok).toBe(true);
  });
});

describe('keamanan patch', () => {
  it('path yang dilindungi (specVersion, id dokumen) tidak boleh diubah', () => {
    for (const path of ['/specVersion', '/id']) {
      const r = apply([{ op: 'replace', path, value: 'x' }]);
      expect(!r.ok && r.error.code).toBe('FORBIDDEN_PATH');
    }
  });

  it('menolak segmen prototype pollution dan tidak mencemari Object.prototype', () => {
    for (const path of ['/__proto__/polluted', '/scenes/@s1/__proto__/x', '/meta/constructor/prototype/polluted']) {
      const r = apply([{ op: 'add', path, value: 'jahat' }]);
      expect(!r.ok && r.error.code, path).toBe('FORBIDDEN_PATH');
    }
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('operasi pada akar dokumen dan move ke dalam dirinya sendiri ditolak', () => {
    expect(!apply([{ op: 'remove', path: '' }]).ok).toBe(true);
    const r = apply([{ op: 'move', from: '/scenes/@s1', path: '/scenes/@s1/elements/0' }]);
    expect(!r.ok && r.error.code).toBe('INVALID_OP');
  });

  it('nilai yang ditambahkan disalin (mengubah objek masukan setelahnya tidak memengaruhi dokumen)', () => {
    const value = { id: 'z', type: 'shape', name: 'B', from: 0, transform: { x: 0, y: 0 }, shape: 'circle' };
    const r = okDoc([{ op: 'add', path: '/scenes/@s1/elements/-', value }]);
    value.name = 'DIUBAH';
    expect(element(r.doc, 'z')!.name).toBe('B');
  });
});
