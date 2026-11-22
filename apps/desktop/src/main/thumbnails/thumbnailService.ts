import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ProjectDocumentData, SceneData } from '@gerak/scene-spec';

/** Bagian jendela render yang dipakai thumbnail (`createRenderWindow` di produksi, tiruan di uji). */
export interface ThumbWindow {
  load(doc: ProjectDocumentData): Promise<void>;
  seek(frame: number): Promise<void>;
  captureJpeg(quality?: number): Promise<Buffer>;
  dispose(): void;
}

export interface ThumbnailDeps {
  projects: { folderOf(id: string): Promise<string>; setThumbnail(id: string, jpeg: Uint8Array): Promise<void> };
  createWindow(size: { width: number; height: number }): Promise<ThumbWindow>;
  /** Setelah antrean kosong selama ini jendela dilepas (memori); default 20 dtk. */
  idleMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
  log?: { warn(...a: unknown[]): void };
}

export interface SceneThumb {
  sceneId: string;
  /** Nama berkas relatif folder proyek, mis. `thumbs/scene-ab12-3f9c0a1b2c3d.jpg` (berisi tanda isi: berubah saat adegan berubah). */
  file: string;
}

export interface ThumbnailResult {
  scenes: SceneThumb[];
  /** `thumbs/poster.jpg` diperbarui (adegan pertama berubah atau poster belum ada). */
  posterUpdated: boolean;
  /** Jumlah adegan yang benar-benar digambar (sisanya dari berkas yang sudah ada). */
  rendered: number;
}

export interface ThumbnailService {
  /**
   * Menyegarkan thumbnail semua adegan dan poster. Adegan yang isinya tak berubah (tanda isi sama) tidak digambar ulang, jadi
   * memanggilnya setelah tiap perubahan murah. Permintaan beruntun pada proyek yang sama digabung ke keadaan terbaru.
   */
  generate(projectId: string, doc: ProjectDocumentData): Promise<ThumbnailResult>;
  /** Melepas jendela render yang menganggur. */
  dispose(): void;
}

export const THUMB_WIDTH = 360;
export const THUMB_QUALITY = 80;

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** Ukuran thumbnail: lebar tetap, tinggi mengikuti rasio proyek (genap). */
export const thumbSize = (settings: { width: number; height: number }): { width: number; height: number } => ({ width: THUMB_WIDTH, height: even((THUMB_WIDTH * settings.height) / settings.width) });

/** Tanda isi satu adegan: berubah bila adegan, ukuran proyek, tema, seed, atau daftar aset berubah. */
export function sceneSignature(scene: SceneData, doc: Pick<ProjectDocumentData, 'settings' | 'assets'>): string {
  const { width, height, fps, themeId, seed } = doc.settings;
  return createHash('sha256').update(JSON.stringify({ scene, width, height, fps, themeId, seed, assets: doc.assets })).digest('hex').slice(0, 12);
}

/** Frame poster di dalam adegan: ±55% — animasi masuk sudah selesai, animasi keluar belum mulai. */
export const posterFrameIn = (scene: Pick<SceneData, 'durationInFrames'>): number => Math.min(scene.durationInFrames - 1, Math.round(scene.durationInFrames * 0.55));

const fileFor = (scene: SceneData, sig: string) => `thumbs/scene-${scene.id}-${sig}.jpg`;
const SCENE_FILE = /^scene-(.+)-([0-9a-f]{12})\.jpg$/;
const exists = (p: string) => stat(p).then(() => true, () => false);

/**
 * Thumbnail adegan dan poster proyek (T-073): digambar di jendela offscreen KECIL milik sendiri (proses renderer terpisah dari
 * preview, jadi preview tak diganggu di thread UI), satu per satu (antrean prioritas rendah). Berkas diberi tanda isi sehingga
 * adegan yang tak berubah tidak digambar ulang dan UI bisa memakai URL baru sebagai cache-buster. Berkas adegan yang sudah
 * tak ada/usang dibersihkan.
 */
export function createThumbnailService(deps: ThumbnailDeps): ThumbnailService {
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const idleMs = deps.idleMs ?? 20_000;

  let queue: Promise<unknown> = Promise.resolve();
  let win: { window: ThumbWindow; key: string } | undefined;
  let idle: unknown;
  /** Permintaan terbaru per proyek: yang menunggu di antrean digantikan agar hanya keadaan terkini yang digambar. */
  const latest = new Map<string, { doc: ProjectDocumentData; token: number }>();
  let tokens = 0;

  const release = () => {
    win?.window.dispose();
    win = undefined;
  };
  const armIdle = () => {
    clearTimer(idle);
    idle = setTimer(release, idleMs);
  };

  async function windowFor(doc: ProjectDocumentData): Promise<ThumbWindow> {
    const size = thumbSize(doc.settings);
    const key = `${size.width}x${size.height}`;
    if (win && win.key !== key) release();
    if (!win) win = { window: await deps.createWindow(size), key };
    // Setiap pekerjaan memuat dokumennya sendiri (adegan, aset, dan tema bisa berubah).
    await win.window.load(doc);
    return win.window;
  }

  async function run(projectId: string, doc: ProjectDocumentData): Promise<ThumbnailResult> {
    const folder = await deps.projects.folderOf(projectId);
    const dir = join(folder, 'thumbs');
    await mkdir(dir, { recursive: true });
    const starts: number[] = [];
    let at = 0;
    for (const s of doc.scenes) {
      starts.push(at);
      at += s.durationInFrames;
    }

    const scenes: SceneThumb[] = [];
    const jpegs = new Map<string, Buffer>();
    let rendered = 0;
    let target: ThumbWindow | undefined;
    for (const [i, scene] of doc.scenes.entries()) {
      const file = fileFor(scene, sceneSignature(scene, doc));
      scenes.push({ sceneId: scene.id, file });
      if (await exists(join(folder, file))) continue; // sudah ada untuk isi yang sama: tak perlu menggambar
      target ??= await windowFor(doc);
      await target.seek(starts[i]! + posterFrameIn(scene));
      const jpeg = await target.captureJpeg(THUMB_QUALITY);
      const tmp = join(dir, `.${file.slice('thumbs/'.length)}.tmp`);
      await writeFile(tmp, jpeg);
      await rename(tmp, join(folder, file));
      jpegs.set(scene.id, jpeg);
      rendered += 1;
    }

    // Buang berkas adegan yang sudah usang (isi lama) atau adegannya sudah dihapus.
    const keep = new Set(scenes.map((s) => s.file.slice('thumbs/'.length)));
    for (const name of await readdir(dir)) if (SCENE_FILE.test(name) && !keep.has(name)) await rm(join(dir, name), { force: true });

    // Poster proyek = thumbnail adegan pertama; diperbarui bila adegan itu baru digambar atau poster belum ada.
    let posterUpdated = false;
    const first = doc.scenes[0];
    if (first) {
      const fresh = jpegs.get(first.id);
      if (fresh || !(await exists(join(dir, 'poster.jpg')))) {
        await deps.projects.setThumbnail(projectId, fresh ?? (await readFile(join(folder, scenes[0]!.file))));
        posterUpdated = true;
      }
    }
    return { scenes, posterUpdated, rendered };
  }

  return {
    generate(projectId, doc) {
      const token = (tokens += 1);
      latest.set(projectId, { doc, token });
      const job = queue.then(async () => {
        const current = latest.get(projectId);
        // Ada permintaan yang lebih baru untuk proyek ini: yang ini digantikan (hasilnya tetap sah untuk pemanggilnya).
        const useDoc = current && current.token > token ? current.doc : doc;
        clearTimer(idle);
        try {
          return await run(projectId, useDoc);
        } catch (e) {
          release(); // jendela mungkin rusak: buat baru pada pekerjaan berikutnya
          deps.log?.warn('[thumb] gagal', e instanceof Error ? e.message.slice(0, 200) : 'error');
          throw e;
        } finally {
          armIdle();
        }
      });
      queue = job.catch(() => undefined);
      return job;
    },
    dispose() {
      clearTimer(idle);
      release();
    },
  };
}
