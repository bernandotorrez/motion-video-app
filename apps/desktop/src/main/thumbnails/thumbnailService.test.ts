import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEmptyProject, type ProjectDocumentData } from '@gerak/scene-spec';
import { createThumbnailService, posterFrameIn, sceneSignature, thumbSize, THUMB_WIDTH, type ThumbWindow } from './thumbnailService';

let root: string;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'gerak-thumb-'));
});
afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

function docOf(durations: number[], over: (d: ProjectDocumentData) => void = () => undefined): ProjectDocumentData {
  const d = createEmptyProject({ title: 'T', aspect: '9:16', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.scenes = durations.map((n, i) => ({ id: `s${i + 1}`, storyboardId: `sb${i + 1}`, name: `A${i + 1}`, recipe: 'object-spotlight' as const, durationInFrames: n, durationLocked: false, background: { kind: 'solid' as const, color: '#000000' }, ambient: [], elements: [] }));
  over(d);
  return d;
}

function setup(over: { failSeek?: boolean; delayMs?: number } = {}) {
  const folder = join(root, `p-${Math.random().toString(36).slice(2, 8)}`);
  const log = { windows: [] as { width: number; height: number }[], seeks: [] as number[], loads: 0, disposed: 0, posters: [] as number[] };
  const timers: { fn: () => void; ms: number; cleared: boolean }[] = [];
  const service = createThumbnailService({
    projects: {
      folderOf: async () => folder,
      // Seperti `projectService.setThumbnail`: menulis thumbs/poster.jpg.
      setThumbnail: async (_id, jpeg) => {
        await mkdir(join(folder, 'thumbs'), { recursive: true });
        await writeFile(join(folder, 'thumbs', 'poster.jpg'), jpeg);
        log.posters.push(jpeg.byteLength);
      },
    },
    createWindow: async (size) => {
      log.windows.push(size);
      let frame = 0;
      const w: ThumbWindow = {
        load: async () => void (log.loads += 1),
        seek: async (f) => {
          if (over.delayMs) await new Promise((r) => setTimeout(r, over.delayMs));
          if (over.failSeek) throw new Error('jendela jatuh');
          frame = f;
          log.seeks.push(f);
        },
        captureJpeg: async () => Buffer.from(`JPEG-frame-${frame}`),
        dispose: () => void (log.disposed += 1),
      };
      return w;
    },
    idleMs: 20_000,
    setTimer: (fn, ms) => {
      const t = { fn, ms, cleared: false };
      timers.push(t);
      return t;
    },
    clearTimer: (h) => void ((h as { cleared: boolean } | undefined) && ((h as { cleared: boolean }).cleared = true)),
  });
  return { service, folder, log, timers };
}

describe('pembantu', () => {
  it('thumbSize: lebar tetap, tinggi mengikuti rasio dan genap', () => {
    expect(thumbSize({ width: 1080, height: 1920 })).toEqual({ width: THUMB_WIDTH, height: 640 });
    expect(thumbSize({ width: 1920, height: 1080 })).toEqual({ width: THUMB_WIDTH, height: 202 });
    expect(thumbSize({ width: 1080, height: 1350 }).height % 2).toBe(0);
  });
  it('posterFrameIn ±55% dan tak melewati frame terakhir', () => {
    expect(posterFrameIn({ durationInFrames: 100 })).toBe(55);
    expect(posterFrameIn({ durationInFrames: 1 })).toBe(0);
    expect(posterFrameIn({ durationInFrames: 2 })).toBe(1);
  });
  it('sceneSignature: sama untuk isi sama; berubah bila adegan, ukuran, tema, atau aset berubah', () => {
    const d = docOf([100]);
    const base = sceneSignature(d.scenes[0]!, d);
    expect(sceneSignature(structuredClone(d.scenes[0]!), structuredClone(d))).toBe(base);
    const moved = structuredClone(d);
    moved.scenes[0]!.name = 'Lain';
    expect(sceneSignature(moved.scenes[0]!, moved)).not.toBe(base);
    const theme = structuredClone(d);
    theme.settings.themeId = 'retro-neon';
    expect(sceneSignature(theme.scenes[0]!, theme)).not.toBe(base);
    const size = structuredClone(d);
    size.settings.width = 720;
    expect(sceneSignature(size.scenes[0]!, size)).not.toBe(base);
    expect(base).toMatch(/^[0-9a-f]{12}$/);
  });
});

describe('createThumbnailService', () => {
  it('menggambar tiap adegan di frame ±55%-nya (indeks global), menyimpan berkas bertanda isi, dan memperbarui poster dari adegan pertama', async () => {
    const s = setup();
    const doc = docOf([100, 60]);
    const r = await s.service.generate('p1', doc);
    expect(r.rendered).toBe(2);
    expect(r.posterUpdated).toBe(true);
    expect(s.log.seeks).toEqual([55, 100 + 33]); // adegan 2 mulai di frame 100
    expect(s.log.windows).toEqual([{ width: 360, height: 640 }]);
    expect(r.scenes.map((x) => x.sceneId)).toEqual(['s1', 's2']);
    for (const t of r.scenes) expect(t.file).toMatch(/^thumbs\/scene-s\d-[0-9a-f]{12}\.jpg$/);
    expect((await readFile(join(s.folder, r.scenes[0]!.file))).toString()).toBe('JPEG-frame-55');
    expect(s.log.posters).toEqual([Buffer.from('JPEG-frame-55').byteLength]);
  });

  it('AC: adegan yang tak berubah tidak digambar ulang; hanya yang berubah (dan berkasnya baru) — poster diperbarui hanya bila adegan pertama berubah', async () => {
    const s = setup();
    const doc = docOf([100, 60]);
    await s.service.generate('p1', doc);
    s.log.seeks.length = 0;
    const same = await s.service.generate('p1', structuredClone(doc));
    expect(same).toMatchObject({ rendered: 0, posterUpdated: false });
    expect(s.log.seeks).toEqual([]);

    const edited = structuredClone(doc);
    edited.scenes[1]!.name = 'Diubah';
    const r2 = await s.service.generate('p1', edited);
    expect(r2).toMatchObject({ rendered: 1, posterUpdated: false });
    expect(s.log.seeks).toEqual([133]);

    const firstEdited = structuredClone(edited);
    firstEdited.scenes[0]!.durationInFrames = 90;
    const r3 = await s.service.generate('p1', firstEdited);
    expect(r3).toMatchObject({ rendered: 1, posterUpdated: true }); // adegan 1 berubah → poster baru; adegan 2 hanya bergeser mulai, isinya sama → tetap dari berkas lama
  });

  it('berkas usang dan berkas adegan yang dihapus dibersihkan; hanya berkas milik adegan sekarang tersisa', async () => {
    const s = setup();
    const doc = docOf([100, 60]);
    await s.service.generate('p1', doc);
    const edited = structuredClone(doc);
    edited.scenes[0]!.name = 'Baru';
    edited.scenes.pop();
    const r = await s.service.generate('p1', edited);
    expect((await readdir(join(s.folder, 'thumbs'))).filter((f) => f.startsWith('scene-'))).toEqual([r.scenes[0]!.file.slice('thumbs/'.length)]);
  });

  it('jendela dipakai ulang antar permintaan (satu jendela kecil), dilepas setelah menganggur, dibuat lagi saat perlu', async () => {
    const s = setup();
    await s.service.generate('p1', docOf([50]));
    const e = docOf([50]);
    e.scenes[0]!.name = 'X';
    await s.service.generate('p1', e);
    expect(s.log.windows).toHaveLength(1);
    expect(s.log.disposed).toBe(0);
    const idle = s.timers.filter((t) => !t.cleared).at(-1)!;
    expect(idle.ms).toBe(20_000);
    idle.fn(); // menganggur
    expect(s.log.disposed).toBe(1);
    const e2 = docOf([50]);
    e2.scenes[0]!.name = 'Y';
    await s.service.generate('p1', e2);
    expect(s.log.windows).toHaveLength(2);
  });

  it('rasio proyek berganti → jendela dibuat ulang pada ukuran baru', async () => {
    const s = setup();
    await s.service.generate('p1', docOf([50]));
    const wide = docOf([50], (d) => {
      d.settings.width = 1920;
      d.settings.height = 1080;
    });
    await s.service.generate('p1', wide);
    expect(s.log.windows).toEqual([{ width: 360, height: 640 }, { width: 360, height: 202 }]);
    expect(s.log.disposed).toBe(1);
  });

  it('permintaan beruntun diserialkan dan yang menunggu digantikan keadaan terbaru (tak menggambar yang sudah usang)', async () => {
    const s = setup({ delayMs: 15 });
    const a = docOf([100]);
    const b = structuredClone(a);
    b.scenes[0]!.name = 'B';
    const c = structuredClone(a);
    c.scenes[0]!.name = 'C';
    const [ra, rb, rc] = await Promise.all([s.service.generate('p1', a), s.service.generate('p1', b), s.service.generate('p1', c)]);
    // Ketiganya diminta sebelum antrean sempat jalan: semuanya dilayani dengan keadaan TERBARU (c), digambar sekali saja.
    expect(s.log.seeks).toHaveLength(1);
    expect(ra.rendered + rb.rendered + rc.rendered).toBe(1);
    expect(ra.scenes[0]!.file).toBe(rc.scenes[0]!.file);
    expect(rb.scenes[0]!.file).toBe(rc.scenes[0]!.file);
  });

  it('gagal menggambar → galat dilaporkan, jendela dilepas, permintaan berikutnya tetap bisa jalan', async () => {
    const s = setup({ failSeek: true });
    await expect(s.service.generate('p1', docOf([50]))).rejects.toThrow('jendela jatuh');
    expect(s.log.disposed).toBe(1);
    await expect(s.service.generate('p1', docOf([50]))).rejects.toThrow('jendela jatuh'); // antrean tidak macet
  });

  it('proyek tanpa adegan: tak ada gambar dan poster tak disentuh', async () => {
    const s = setup();
    const r = await s.service.generate('p1', docOf([]));
    expect(r).toEqual({ scenes: [], posterUpdated: false, rendered: 0 });
    expect(s.log.windows).toEqual([]);
  });
});
