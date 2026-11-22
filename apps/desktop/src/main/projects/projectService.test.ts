import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ProjectDocument, type ProjectDocumentData } from '@gerak/scene-spec';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type OpenedDatabase } from '../db/database';
import { projects } from '../db/schema';
import { createProjectService, MAX_SNAPSHOTS, PROJECT_FILE, slugify, snapshotTime, type ProjectService } from './projectService';

let dir: string;
let root: string;
let opened: OpenedDatabase;
let clock: number;
let counter: number;
const roots = new Map<string, string>();
const trashed: string[] = [];

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gerak-proj-'));
  root = join(dir, 'Proyek');
  opened = openDatabase(join(dir, 'gerak.db'));
  clock = Date.parse('2026-11-22T10:00:00.000Z');
  counter = 0;
  roots.clear();
  trashed.length = 0;
});
afterEach(async () => {
  opened.close();
  await rm(dir, { recursive: true, force: true });
});

const make = (over: Partial<Parameters<typeof createProjectService>[0]> = {}): ProjectService =>
  createProjectService({
    db: opened.db,
    projectsDir: () => root,
    trash: async (p) => {
      trashed.push(p);
      await rm(p, { recursive: true, force: true });
    },
    registerAssetRoot: (id, d) => void roots.set(id, d),
    unregisterAssetRoot: (id) => void roots.delete(id),
    now: () => new Date(clock),
    newId: () => `id${++counter}`,
    snapshotIntervalMs: 0,
    ...over,
  });

const INPUT = { title: 'Petualangan Kancil', aspect: '9:16' as const, themeId: 'flat-2d' };
const fileOf = (id: string) => join(root, `petualangan-kancil-${id}`, PROJECT_FILE);
const readDoc = async (path: string) => JSON.parse(await readFile(path, 'utf8')) as ProjectDocumentData;

describe('slugify', () => {
  it.each([['Petualangan Kancil', 'petualangan-kancil'], ['  Éclair & Crème!  ', 'eclair-creme'], ['日本語', 'proyek'], ['', 'proyek'],
    ['a'.repeat(80), 'a'.repeat(40)], ['../../etc/passwd', 'etc-passwd'], ['A/B\\C', 'a-b-c']])('%j → %s', (title, slug) => {
    expect(slugify(title)).toBe(slug);
  });
});

describe('snapshotTime', () => {
  it('membaca cap waktu dari nama berkas dan menolak nama lain', () => {
    expect(snapshotTime('snapshot-2026-11-22T10-00-05-123Z.json')).toBe(Date.parse('2026-11-22T10:00:05.123Z'));
    expect(snapshotTime('snapshot-x.json')).toBeUndefined();
    expect(snapshotTime('project.json')).toBeUndefined();
  });
});

describe('create', () => {
  it('membuat struktur folder 02 §6.1, project.json valid, indeks, dan root aset', async () => {
    const s = make();
    const doc = await s.create(INPUT);
    expect(doc.id).toBe('id1');
    expect(ProjectDocument.safeParse(await readDoc(fileOf('id1'))).success).toBe(true);
    const folder = join(root, 'petualangan-kancil-id1');
    for (const sub of ['assets', 'audio/vo', 'audio/music', 'thumbs', 'history', 'renders']) expect((await stat(join(folder, sub))).isDirectory()).toBe(true);
    expect(roots.get('id1')).toBe(folder);
    expect(opened.db.select().from(projects).all()).toMatchObject([{ id: 'id1', title: 'Petualangan Kancil', aspect: '9:16', path: folder, durationSec: 0 }]);
  });

  it('judul berbahaya tidak bisa keluar dari folder proyek', async () => {
    const s = make();
    await s.create({ ...INPUT, title: '../../../../tmp/jahat' });
    expect((await readdir(root)).every((n) => !n.includes('..') && !n.includes('/'))).toBe(true);
    expect(await readdir(root)).toEqual(['tmp-jahat-id1']);
  });
});

describe('open & list', () => {
  it('open: membaca dokumen dan memperbarui lastOpenedAt; id liar/tidak ada → NOT_FOUND', async () => {
    const s = make();
    await s.create(INPUT);
    clock += 5000;
    expect((await s.open('id1')).meta.title).toBe('Petualangan Kancil');
    expect(opened.db.select().from(projects).get()?.lastOpenedAt).toBe('2026-11-22T10:00:05.000Z');
    for (const bad of ['nope', '../../etc', 'ID1', '', 'a b']) await expect(s.open(bad)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('open: JSON rusak → SPEC_INVALID; versi terlalu baru → pesan "perbarui aplikasi"; berkas hilang → NOT_FOUND', async () => {
    const s = make();
    await s.create(INPUT);
    await writeFile(fileOf('id1'), '{ rusak');
    await expect(s.open('id1')).rejects.toMatchObject({ code: 'SPEC_INVALID', userMessage: 'error.project.corrupt' });
    await writeFile(fileOf('id1'), JSON.stringify({ specVersion: 99 }));
    await expect(s.open('id1')).rejects.toMatchObject({ code: 'SPEC_INVALID', userMessage: 'error.project.tooNew' });
    await rm(fileOf('id1'));
    await expect(s.open('id1')).rejects.toMatchObject({ code: 'NOT_FOUND', userMessage: 'error.project.fileMissing' });
  });

  it('list: terakhir dibuka dulu, yang belum pernah dibuka di bawah; folder yang hilang disembunyikan', async () => {
    const s = make();
    await s.create({ ...INPUT, title: 'A' });
    clock += 1000;
    await s.create({ ...INPUT, title: 'B' });
    clock += 1000;
    await s.create({ ...INPUT, title: 'C' });
    opened.db.update(projects).set({ lastOpenedAt: null }).where(eq(projects.id, 'id3')).run();
    clock += 1000;
    await s.open('id1');
    expect((await s.list()).map((p) => p.title)).toEqual(['A', 'B', 'C']);
    await rm(join(root, 'b-id2'), { recursive: true });
    expect((await s.list()).map((p) => p.title)).toEqual(['A', 'C']);
  });

  it('list: pencarian judul tanpa membedakan huruf besar/kecil; % dan _ diperlakukan harfiah', async () => {
    const s = make();
    await s.create({ ...INPUT, title: 'Laut Malam' });
    await s.create({ ...INPUT, title: 'Diskon 50% hari ini' });
    await s.create({ ...INPUT, title: 'snake_case' });
    expect((await s.list('laut')).map((p) => p.title)).toEqual(['Laut Malam']);
    expect((await s.list('LAUT')).map((p) => p.title)).toEqual(['Laut Malam']);
    expect((await s.list('50%')).map((p) => p.title)).toEqual(['Diskon 50% hari ini']);
    expect((await s.list('%')).map((p) => p.title)).toEqual(['Diskon 50% hari ini']);
    expect((await s.list('e_c')).map((p) => p.title)).toEqual(['snake_case']);
    expect(await s.list('tidak ada')).toEqual([]);
  });

  it('list mengembalikan thumbnail (gerak-asset://) hanya setelah poster dibuat', async () => {
    const s = make();
    await s.create(INPUT);
    expect((await s.list())[0]).not.toHaveProperty('thumbUrl');
    await s.setThumbnail('id1', new Uint8Array([0xff, 0xd8, 0xff, 0xd9]));
    expect((await s.list())[0]?.thumbUrl).toBe('gerak-asset://id1/thumbs/poster.jpg');
    expect([...(await readFile(join(root, 'petualangan-kancil-id1', 'thumbs', 'poster.jpg')))]).toEqual([0xff, 0xd8, 0xff, 0xd9]);
  });

  it('registerRoots mendaftarkan root semua proyek terindeks', async () => {
    const s = make();
    await s.create(INPUT);
    await s.create({ ...INPUT, title: 'Kedua' });
    roots.clear();
    s.registerRoots();
    expect([...roots.keys()].sort()).toEqual(['id1', 'id2']);
  });
});

describe('save', () => {
  it('menyimpan, memperbarui updatedAt dan indeks (durasi, tema, judul), tanpa berkas .tmp', async () => {
    const s = make();
    const doc = await s.create(INPUT);
    clock += 60_000;
    const edited: ProjectDocumentData = { ...doc, meta: { ...doc.meta, title: 'Judul Baru' }, settings: { ...doc.settings, themeId: 'cinematic-story' } };
    const { savedAt } = await s.save('id1', edited);
    expect(savedAt).toBe('2026-11-22T10:01:00.000Z');
    const onDisk = await readDoc(fileOf('id1'));
    expect(onDisk.meta).toMatchObject({ title: 'Judul Baru', updatedAt: savedAt });
    expect(opened.db.select().from(projects).get()).toMatchObject({ title: 'Judul Baru', themeId: 'cinematic-story', updatedAt: savedAt });
    expect((await readdir(join(root, 'petualangan-kancil-id1'))).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('dokumen dengan id lain ditolak dan berkas tidak berubah', async () => {
    const s = make();
    const doc = await s.create(INPUT);
    const before = await readFile(fileOf('id1'), 'utf8');
    await expect(s.save('id1', { ...doc, id: 'id-lain' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await readFile(fileOf('id1'), 'utf8')).toBe(before);
  });

  it('CRASH saat rename: project.json lama utuh, tmp dibersihkan, indeks tidak berubah', async () => {
    const good = make();
    const doc = await good.create(INPUT);
    const before = await readFile(fileOf('id1'), 'utf8');
    const crashing = make({ io: { rename: async () => { throw new Error('daya mati'); } } });
    await expect(crashing.save('id1', { ...doc, meta: { ...doc.meta, title: 'TIDAK BOLEH TERSIMPAN' } })).rejects.toThrow('daya mati');
    expect(await readFile(fileOf('id1'), 'utf8')).toBe(before);
    expect((await readdir(join(root, 'petualangan-kancil-id1'))).filter((f) => f.endsWith('.tmp'))).toEqual([]);
    expect(opened.db.select().from(projects).get()?.title).toBe('Petualangan Kancil');
    expect((await good.open('id1')).meta.title).toBe('Petualangan Kancil');
  });

  it('CRASH saat menulis berkas sementara (disk penuh): berkas lama utuh', async () => {
    const good = make();
    const doc = await good.create(INPUT);
    const before = await readFile(fileOf('id1'), 'utf8');
    const full = make({ io: { writeFile: async (p) => { await writeFile(p, '{ setengah'); throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }); } } });
    await expect(full.save('id1', doc)).rejects.toThrow('ENOSPC');
    expect(await readFile(fileOf('id1'), 'utf8')).toBe(before);
    expect((await readdir(join(root, 'petualangan-kancil-id1'))).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('sisa .tmp dari crash proses sebelumnya tidak mengganggu open maupun save berikutnya', async () => {
    const s = make();
    const doc = await s.create(INPUT);
    await writeFile(`${fileOf('id1')}.tmp`, '{ setengah ditulis');
    expect((await s.open('id1')).meta.title).toBe('Petualangan Kancil');
    await s.save('id1', doc);
    expect((await readdir(join(root, 'petualangan-kancil-id1'))).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('save bersamaan pada proyek yang sama diserialkan dan hasil akhirnya yang terakhir', async () => {
    const s = make();
    const doc = await s.create(INPUT);
    await Promise.all([1, 2, 3, 4, 5].map((n) => s.save('id1', { ...doc, meta: { ...doc.meta, title: `V${n}` } })));
    expect((await readDoc(fileOf('id1'))).meta.title).toBe('V5');
  });
});

describe('snapshot history/', () => {
  const snaps = async () => (await readdir(join(root, 'petualangan-kancil-id1', 'history'))).filter((f) => f.startsWith('snapshot-')).sort();

  it('menyimpan versi sebelumnya (isi lama, bukan baru) sebelum menimpa', async () => {
    const s = make();
    const doc = await s.create(INPUT);
    clock += 1000;
    await s.save('id1', { ...doc, meta: { ...doc.meta, title: 'Edit 1' } });
    const [first] = await snaps();
    expect((await readDoc(join(root, 'petualangan-kancil-id1', 'history', first!))).meta.title).toBe('Petualangan Kancil');
  });

  it(`dipangkas ke ${MAX_SNAPSHOTS} terbaru`, async () => {
    const s = make();
    const doc = await s.create(INPUT);
    for (let i = 1; i <= MAX_SNAPSHOTS + 7; i += 1) {
      clock += 1000;
      await s.save('id1', { ...doc, meta: { ...doc.meta, title: `Edit ${i}` } });
    }
    const files = await snaps();
    expect(files).toHaveLength(MAX_SNAPSHOTS);
    // Yang tertua dibuang: snapshot paling awal (isi "Petualangan Kancil") sudah tidak ada.
    const titles = await Promise.all(files.map(async (f) => (await readDoc(join(root, 'petualangan-kancil-id1', 'history', f))).meta.title));
    expect(titles).not.toContain('Petualangan Kancil');
    expect(titles.at(-1)).toBe(`Edit ${MAX_SNAPSHOTS + 6}`);
  });

  it('autosave rapat tidak membanjiri riwayat: snapshot paling sering sekali per interval', async () => {
    const s = make({ snapshotIntervalMs: 120_000 });
    const doc = await s.create(INPUT);
    for (let i = 0; i < 10; i += 1) {
      clock += 5000;
      await s.save('id1', { ...doc, meta: { ...doc.meta, title: `E${i}` } });
    }
    expect(await snaps()).toHaveLength(1);
    clock += 130_000; // interval terlewati
    await s.save('id1', { ...doc, meta: { ...doc.meta, title: 'Lagi' } });
    expect(await snaps()).toHaveLength(2);
  });

  it('kegagalan snapshot tidak menggagalkan penyimpanan', async () => {
    const warn = vi.fn();
    const s = make({ log: { warn } });
    const doc = await s.create(INPUT);
    await rm(join(root, 'petualangan-kancil-id1', 'history'), { recursive: true });
    await writeFile(join(root, 'petualangan-kancil-id1', 'history'), 'bukan folder');
    await expect(s.save('id1', { ...doc, meta: { ...doc.meta, title: 'Tetap tersimpan' } })).resolves.toBeDefined();
    expect((await readDoc(fileOf('id1'))).meta.title).toBe('Tetap tersimpan');
    expect(warn).toHaveBeenCalled();
  });
});

describe('rename / duplicate / delete', () => {
  it('rename mengubah judul di project.json dan indeks; folder tetap (id stabil)', async () => {
    const s = make();
    await s.create(INPUT);
    clock += 1000;
    const summary = await s.rename('id1', 'Nama Baru');
    expect(summary).toMatchObject({ id: 'id1', title: 'Nama Baru' });
    expect((await readDoc(fileOf('id1'))).meta.title).toBe('Nama Baru');
    expect(await readdir(root)).toEqual(['petualangan-kancil-id1']);
  });

  it('duplicate: id baru, aset/audio/thumbnail disalin, riwayat dan render tidak; asal tidak berubah', async () => {
    const s = make();
    await s.create(INPUT);
    const src = join(root, 'petualangan-kancil-id1');
    await writeFile(join(src, 'assets', 'a.png'), 'png');
    await mkdir(join(src, 'audio', 'vo'), { recursive: true });
    await writeFile(join(src, 'audio', 'vo', 'scene-1.mp3'), 'mp3');
    await writeFile(join(src, 'renders', 'hasil.mp4'), 'mp4');
    await writeFile(join(src, 'history', 'snapshot-x.json'), '{}');
    await s.setThumbnail('id1', new Uint8Array([1, 2, 3]));
    clock += 5000;
    const copy = await s.duplicate('id1');
    expect(copy).toMatchObject({ id: 'id2', title: 'Petualangan Kancil (salinan)', thumbUrl: 'gerak-asset://id2/thumbs/poster.jpg' });
    const dst = join(root, 'petualangan-kancil-salinan-id2');
    expect(await readFile(join(dst, 'assets', 'a.png'), 'utf8')).toBe('png');
    expect(await readFile(join(dst, 'audio', 'vo', 'scene-1.mp3'), 'utf8')).toBe('mp3');
    expect(await readdir(join(dst, 'renders'))).toEqual([]);
    expect(await readdir(join(dst, 'history'))).toEqual([]);
    const doc = await readDoc(join(dst, PROJECT_FILE));
    expect(doc).toMatchObject({ id: 'id2', meta: { title: 'Petualangan Kancil (salinan)', createdAt: '2026-11-22T10:00:05.000Z' } });
    expect((await readDoc(fileOf('id1'))).meta.title).toBe('Petualangan Kancil');
    expect(roots.get('id2')).toBe(dst);
  });

  it('duplicate yang gagal di tengah tidak meninggalkan folder setengah jadi atau baris indeks', async () => {
    const s = make({ io: { rename: async () => { throw new Error('gagal'); } } });
    const good = make();
    await good.create(INPUT);
    await expect(s.duplicate('id1')).rejects.toThrow('gagal');
    expect(await readdir(root)).toEqual(['petualangan-kancil-id1']);
    expect(opened.db.select().from(projects).all()).toHaveLength(1);
  });

  it('delete: ke Trash OS (bukan hapus permanen), indeks dan render ikut bersih, root aset dilepas', async () => {
    const s = make({ trash: async (p) => void trashed.push(p) }); // tong sampah palsu: folder dibiarkan
    await s.create(INPUT);
    opened.db.insert((await import('../db/schema')).renders).values({ id: 'r1', projectId: 'id1', preset: 'standard', status: 'done' }).run();
    await s.delete('id1');
    expect(trashed).toEqual([join(root, 'petualangan-kancil-id1')]);
    expect((await stat(join(root, 'petualangan-kancil-id1'))).isDirectory()).toBe(true);
    expect(opened.db.select().from(projects).all()).toEqual([]);
    expect(roots.has('id1')).toBe(false);
    expect(await s.list()).toEqual([]);
  });

  it('delete: tempat sampah gagal → error jelas dan proyek tetap utuh', async () => {
    const s = make({ trash: async () => { throw new Error('tidak bisa'); } });
    await s.create(INPUT);
    await expect(s.delete('id1')).rejects.toMatchObject({ code: 'UNKNOWN', userMessage: 'error.project.trashFailed' });
    expect(opened.db.select().from(projects).all()).toHaveLength(1);
    expect(roots.has('id1')).toBe(true);
  });

  it('delete proyek yang foldernya sudah hilang tetap membersihkan indeks', async () => {
    const s = make();
    await s.create(INPUT);
    await rm(join(root, 'petualangan-kancil-id1'), { recursive: true });
    await s.delete('id1');
    expect(opened.db.select().from(projects).all()).toEqual([]);
  });
});

describe('rebuildIndex (T-034)', () => {
  it('DB dihapus → semua proyek muncul kembali dari folder, lengkap dengan thumbnail dan root aset', async () => {
    const s = make();
    await s.create({ ...INPUT, title: 'Satu' });
    await s.create({ ...INPUT, title: 'Dua' });
    await s.setThumbnail('id2', new Uint8Array([1]));
    opened.close();
    for (const f of await readdir(dir)) if (f.startsWith('gerak.db')) await rm(join(dir, f));
    opened = openDatabase(join(dir, 'gerak.db'));
    roots.clear();
    const fresh = make();
    expect(await fresh.list()).toEqual([]);
    expect(await fresh.rebuildIndex()).toEqual({ found: 2, skipped: 0 });
    const list = await fresh.list();
    expect(list.map((p) => p.title).sort()).toEqual(['Dua', 'Satu']);
    expect(list.find((p) => p.title === 'Dua')?.thumbUrl).toBe('gerak-asset://id2/thumbs/poster.jpg');
    expect([...roots.keys()].sort()).toEqual(['id1', 'id2']);
    expect((await fresh.open('id1')).meta.title).toBe('Satu');
  });

  it('idempoten: dijalankan dua kali tidak menggandakan baris dan mempertahankan lastOpenedAt', async () => {
    const s = make();
    await s.create(INPUT);
    clock += 1000;
    await s.open('id1');
    const opened1 = opened.db.select().from(projects).get()?.lastOpenedAt;
    await s.rebuildIndex();
    await s.rebuildIndex();
    expect(opened.db.select().from(projects).all()).toHaveLength(1);
    expect(opened.db.select().from(projects).get()?.lastOpenedAt).toBe(opened1);
  });

  it('memperbarui baris usang dari isi project.json (judul/durasi yang diedit di luar aplikasi)', async () => {
    const s = make();
    const doc = await s.create(INPUT);
    await writeFile(fileOf('id1'), JSON.stringify({ ...doc, meta: { ...doc.meta, title: 'Diedit Manual' } }));
    await s.rebuildIndex();
    expect(opened.db.select().from(projects).get()?.title).toBe('Diedit Manual');
  });

  it('melewati proyek rusak/kembar/id tidak valid tanpa menggagalkan yang lain; folder non-proyek diabaikan', async () => {
    const s = make();
    const doc = await s.create(INPUT);
    await mkdir(join(root, 'rusak-x'), { recursive: true });
    await writeFile(join(root, 'rusak-x', PROJECT_FILE), '{ rusak');
    await mkdir(join(root, 'catatan-pribadi'), { recursive: true });
    await mkdir(join(root, 'zzz-kembar'), { recursive: true });
    await writeFile(join(root, 'zzz-kembar', PROJECT_FILE), JSON.stringify(doc)); // salinan manual: id sama
    await mkdir(join(root, 'id-liar'), { recursive: true });
    await writeFile(join(root, 'id-liar', PROJECT_FILE), JSON.stringify({ ...doc, id: 'ID_Liar' }));
    const warn = vi.fn();
    const result = await make({ log: { warn } }).rebuildIndex();
    expect(result).toEqual({ found: 1, skipped: 3 });
    expect(warn).toHaveBeenCalledTimes(3);
    expect(opened.db.select().from(projects).all().map((r) => r.id)).toEqual(['id1']);
  });

  it('folder induk belum ada → hasil kosong, tidak error', async () => {
    expect(await make({ projectsDir: () => join(dir, 'tidak-ada') }).rebuildIndex()).toEqual({ found: 0, skipped: 0 });
  });

  it('tidak menghapus baris proyek yang foldernya di luar folder induk saat ini', async () => {
    const s = make();
    await s.create(INPUT);
    const other = make({ projectsDir: () => join(dir, 'folder-lain') });
    await other.rebuildIndex();
    expect(opened.db.select().from(projects).all()).toHaveLength(1);
  });
});
