import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectDocument, createEmptyProject, type ProjectDocumentData } from '@gerak/scene-spec';
import { createProjectStore } from './projectStore';

const base = () => createEmptyProject({ title: 'Awal', aspect: '16:9', themeId: 'flat-2d', id: 'proj000001', seed: 7, now: new Date('2026-11-22T00:00:00Z') });

function setup(opts: { save?: (d: ProjectDocumentData) => Promise<void> } = {}) {
  const saved: ProjectDocumentData[] = [];
  let tick = 0;
  const ps = createProjectStore({
    save: opts.save ?? (async (d) => void saved.push(d)),
    now: () => new Date(Date.UTC(2026, 10, 22, 0, 0, ++tick)),
  });
  ps.load(base());
  return { ps, saved, doc: () => ps.store.getState().doc! };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('projectStore — undo/redo', () => {
  it('AC: 100 aksi → undo 100× kembali persis ke dokumen awal; redo 100× ke akhir', () => {
    const { ps, doc } = setup();
    const initial = doc();
    for (let i = 0; i < 100; i++) ps.apply(`Judul ${i}`, (d) => void (d.meta.title = `Judul ${i}`));
    const final = doc();
    expect(final.meta.title).toBe('Judul 99');
    expect(ps.store.getState().past).toHaveLength(100);
    for (let i = 0; i < 100; i++) expect(ps.undo()).toBeDefined();
    expect(doc()).toEqual(initial);
    expect(ps.undo()).toBeUndefined();
    for (let i = 0; i < 100; i++) expect(ps.redo()).toBeDefined();
    expect(doc()).toEqual(final);
    expect(ps.redo()).toBeUndefined();
  });

  it('setiap langkah berlabel dan aksi baru membuang riwayat redo', () => {
    const { ps, doc } = setup();
    ps.apply('Ganti judul', (d) => void (d.meta.title = 'A'));
    ps.apply('Ganti brief', (d) => void (d.meta.brief = 'B'));
    expect(ps.undo()?.label).toBe('Ganti brief');
    expect(ps.store.getState().future).toHaveLength(1);
    ps.apply('Ganti bahasa', (d) => void (d.meta.language = 'en'));
    expect(ps.store.getState().future).toHaveLength(0);
    expect(doc().meta).toMatchObject({ title: 'A', brief: '', language: 'en' });
  });

  it('aksi yang tidak mengubah apa pun bukan langkah undo dan tidak memicu simpan', () => {
    const { ps, saved } = setup();
    expect(ps.apply('Tak berubah', (d) => void (d.meta.title = 'Awal'))).toBe(false);
    expect(ps.store.getState().past).toHaveLength(0);
    vi.advanceTimersByTime(5000);
    expect(saved).toHaveLength(0);
  });

  it('gesture: perubahan beruntun (geser slider) = satu langkah undo; gesture baru = langkah baru', () => {
    const { ps, doc } = setup();
    for (let i = 1; i <= 30; i++) ps.apply('Ubah kecepatan', (d) => void (d.settings.seed = i), { gesture: 'g1' });
    ps.endGesture();
    ps.apply('Ubah kecepatan', (d) => void (d.settings.seed = 99), { gesture: 'g2' });
    expect(ps.store.getState().past).toHaveLength(2);
    ps.undo();
    expect(doc().settings.seed).toBe(30);
    ps.undo();
    expect(doc().settings.seed).toBe(7);
    ps.redo();
    expect(doc().settings.seed).toBe(30);
  });

  it('gesture yang sama setelah undo tidak ikut menggabung ke langkah lama', () => {
    const { ps, doc } = setup();
    ps.apply('A', (d) => void (d.settings.seed = 1), { gesture: 'g' });
    ps.undo();
    ps.apply('B', (d) => void (d.settings.seed = 2), { gesture: 'g' });
    expect(ps.store.getState().past).toHaveLength(1);
    ps.undo();
    expect(doc().settings.seed).toBe(7);
  });

  it('undo/redo mengembalikan juga meta.updatedAt', () => {
    const { ps, doc } = setup();
    const before = doc().meta.updatedAt;
    ps.apply('Ganti judul', (d) => void (d.meta.title = 'X'));
    expect(doc().meta.updatedAt).not.toBe(before);
    ps.undo();
    expect(doc().meta.updatedAt).toBe(before);
  });

  it('dokumen tetap valid terhadap skema setelah rangkaian aksi dan undo', () => {
    const { ps, doc } = setup();
    ps.apply('Judul', (d) => void (d.meta.title = 'Baru'));
    ps.apply('Takarir', (d) => void (d.captions.enabled = false));
    ps.undo();
    expect(ProjectDocument.safeParse(doc()).error?.issues ?? []).toEqual([]);
  });

  it('load mengosongkan riwayat', () => {
    const { ps } = setup();
    ps.apply('A', (d) => void (d.meta.title = 'A'));
    ps.load(base());
    expect(ps.store.getState()).toMatchObject({ past: [], future: [], saveState: 'idle' });
  });
});

describe('projectStore — applyDoc (hasil patch AI)', () => {
  it('mengganti hanya bagian yang berbeda sebagai satu langkah undo berlabel; undo mengembalikan semuanya', () => {
    const { ps, doc } = setup();
    const before = doc();
    const next = { ...before, meta: { ...before.meta, title: 'Dari chat' }, captions: { ...before.captions, enabled: false } };
    expect(ps.applyDoc('Chat: judul', next)).toBe(true);
    expect(doc().meta.title).toBe('Dari chat');
    expect(doc().captions.enabled).toBe(false);
    expect(doc().settings).toBe(before.settings); // bagian yang sama tidak disentuh
    expect(ps.store.getState().past).toHaveLength(1);
    expect(ps.store.getState().past[0]!.label).toBe('Chat: judul');
    ps.undo();
    expect(doc().meta.title).toBe('Awal');
    expect(doc().captions.enabled).toBe(true);
  });
  it('dokumen yang sama → false, bukan langkah undo', () => {
    const { ps, doc } = setup();
    expect(ps.applyDoc('Tak ada', structuredClone(doc()))).toBe(false);
    expect(ps.store.getState().past).toHaveLength(0);
  });
});

describe('projectStore — autosave', () => {
  it('menyimpan 1 dtk setelah perubahan TERAKHIR (debounce), sekali saja', async () => {
    const { ps, saved } = setup();
    ps.apply('A', (d) => void (d.meta.title = 'A'));
    vi.advanceTimersByTime(900);
    ps.apply('B', (d) => void (d.meta.title = 'B'));
    vi.advanceTimersByTime(900);
    expect(saved).toHaveLength(0);
    expect(ps.store.getState().saveState).toBe('dirty');
    await vi.advanceTimersByTimeAsync(100);
    expect(saved).toHaveLength(1);
    expect(saved[0]!.meta.title).toBe('B');
    expect(ps.store.getState().saveState).toBe('saved');
  });

  it('AC: tidak memblokir UI — aksi tetap berjalan sinkron saat simpan lambat, lalu satu putaran susulan', async () => {
    let release!: () => void;
    const calls: string[] = [];
    const { ps, doc } = setup({
      save: (d) => {
        calls.push(d.meta.title);
        return new Promise<void>((r) => (release = r));
      },
    });
    ps.apply('A', (d) => void (d.meta.title = 'A'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(ps.store.getState().saveState).toBe('saving');
    // Pengguna terus mengedit selagi penyimpanan berjalan.
    expect(ps.apply('B', (d) => void (d.meta.title = 'B'))).toBe(true);
    expect(doc().meta.title).toBe('B');
    await vi.advanceTimersByTimeAsync(2000);
    expect(calls).toEqual(['A']); // tidak tumpang tindih
    release();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(1000);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toEqual(['A', 'B']);
    expect(ps.store.getState().saveState).toBe('saved');
  });

  it('galat simpan → status error, perubahan tidak hilang, flush mencoba lagi', async () => {
    let fail = true;
    const saved: string[] = [];
    const { ps } = setup({
      save: async (d) => {
        if (fail) throw new Error('disk penuh');
        saved.push(d.meta.title);
      },
    });
    ps.apply('A', (d) => void (d.meta.title = 'A'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(ps.store.getState().saveState).toBe('error');
    fail = false;
    await ps.flush();
    expect(saved).toEqual(['A']);
    expect(ps.store.getState().saveState).toBe('saved');
  });

  it('undo juga disimpan', async () => {
    const { ps, saved } = setup();
    ps.apply('A', (d) => void (d.meta.title = 'A'));
    await vi.advanceTimersByTimeAsync(1000);
    ps.undo();
    await vi.advanceTimersByTimeAsync(1000);
    expect(saved.map((d) => d.meta.title)).toEqual(['A', 'Awal']);
  });

  it('flush menyimpan segera tanpa menunggu jeda', async () => {
    const { ps, saved } = setup();
    ps.apply('A', (d) => void (d.meta.title = 'A'));
    await ps.flush();
    expect(saved).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(saved).toHaveLength(1);
  });

  it('terkunci (AI bekerja): tak ada perubahan lokal maupun simpan; membuka kunci menyimpan sisa perubahan', async () => {
    const { ps, saved } = setup();
    ps.apply('A', (d) => void (d.meta.title = 'A'));
    ps.setLocked(true);
    await vi.advanceTimersByTimeAsync(3000);
    expect(saved).toHaveLength(0);
    expect(ps.apply('B', (d) => void (d.meta.title = 'B'))).toBe(false);
    expect(ps.undo()).toBeUndefined();
    ps.setLocked(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(saved.map((d) => d.meta.title)).toEqual(['A']);
  });
});
