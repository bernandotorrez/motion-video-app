import { readCodeTrust, writeCodeTrust } from './codeTrust';
import { constants } from 'node:fs';
import { cp, mkdir, open, readdir, readFile, rename, rm, stat, unlink } from 'node:fs/promises';
import { basename, join } from 'node:path';
import {
  AppError,
  type CreateProjectInputData,
  type ProjectSnapshotSummaryData,
  type ProjectSummaryData,
} from '@gerak/ipc-contract';
import {
  createEmptyProject,
  framesToSec,
  migrate,
  newId,
  totalFrames,
  type ProjectDocumentData,
} from '@gerak/scene-spec';
import { asc, desc, eq, sql } from 'drizzle-orm';
import type { AppDb } from '../db/database';
import { projects } from '../db/schema';

export const PROJECT_FILE = 'project.json';
export const MAX_SNAPSHOTS = 50;
const SUBDIRS = ['assets', 'audio/vo', 'audio/music', 'thumbs', 'history', 'renders'] as const;
const POSTER = 'thumbs/poster.jpg';
const ID_RE = /^[a-z0-9-]{1,40}$/;

/** Operasi berkas yang disuntik agar tes bisa mensimulasikan crash di tengah penulisan. */
export interface ProjectIo {
  writeFile(path: string, data: string | Uint8Array): Promise<void>;
  rename(from: string, to: string): Promise<void>;
}

export interface ProjectServiceOptions {
  db: AppDb;
  /** Folder induk proyek (dari settings; dibaca setiap kali agar perubahan settings berlaku). */
  projectsDir: () => string;
  /** Memindahkan ke Trash/Recycle Bin OS (`shell.trashItem`). */
  trash: (path: string) => Promise<void>;
  registerAssetRoot: (id: string, dir: string) => void;
  unregisterAssetRoot: (id: string) => void;
  /** Akhiran judul salinan sesuai bahasa UI. */
  copySuffix?: () => string;
  /** Jarak minimum antar snapshot `history/` (autosave sering; tanpa ini 50 slot habis dalam menit). */
  snapshotIntervalMs?: number;
  io?: Partial<ProjectIo>;
  now?: () => Date;
  newId?: () => string;
  log?: { warn(...a: unknown[]): void };
}

export interface ProjectService {
  list(query?: string): Promise<ProjectSummaryData[]>;
  create(input: CreateProjectInputData): Promise<ProjectDocumentData>;
  open(id: string): Promise<ProjectDocumentData>;
  save(id: string, doc: ProjectDocumentData): Promise<{ savedAt: string }>;
  rename(id: string, title: string): Promise<ProjectSummaryData>;
  duplicate(id: string): Promise<ProjectSummaryData>;
  delete(id: string): Promise<void>;
  /** Daftar snapshot riwayat proyek dari `history/` (terbaru dulu). */
  listSnapshots(id: string): Promise<ProjectSnapshotSummaryData[]>;
  /** Menyimpan snapshot langsung (bypass interval autosave; `Cmd/Ctrl+S`). */
  createSnapshot(id: string, opts?: { label?: string; doc?: ProjectDocumentData }): Promise<ProjectSnapshotSummaryData>;
  /** Memulihkan snapshot tertentu ke `project.json` & indeks DB setelah membuat cadangan aman. */
  restoreSnapshot(id: string, snapshotId: string): Promise<ProjectDocumentData>;
  /** Menulis `thumbs/poster.jpg` (dari render runtime) dan menautkannya ke indeks. */
  setThumbnail(id: string, jpeg: Uint8Array): Promise<void>;
  /** Folder proyek (untuk modul main lain seperti impor aset). */
  folderOf(id: string): Promise<string>;
  /**
   * Memindai folder proyek dan menambah/memperbarui baris indeks dari `project.json` (DB hilang/rusak, atau proyek
   * disalin manual ke folder). Idempoten. Baris yang folder-nya hilang TIDAK dihapus: folder induk bisa saja diganti
   * di settings, dan `list` sudah menyembunyikan yang hilang.
   */
  rebuildIndex(): Promise<{ found: number; skipped: number }>;
  /** Mendaftarkan root aset semua proyek terindeks (agar thumbnail di Beranda bisa dimuat sebelum proyek dibuka). */
  registerRoots(): void;
}

/** `snapshot-2026-11-22T10-00-00-000Z.json` → epoch ms; `undefined` bila namanya bukan hasil kita. */
export function snapshotTime(name: string): number | undefined {
  const m = /^snapshot-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z\.json$/.exec(name);
  if (!m) return undefined;
  const t = Date.parse(`${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z`);
  return Number.isNaN(t) ? undefined : t;
}

export function slugify(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return slug || 'proyek';
}

const exists = (p: string) => stat(p).then(() => true, () => false);
const notFound = () => new AppError('NOT_FOUND', 'error.project.notFound');

const defaultIo: ProjectIo = {
  /** tulis → fsync → tutup: data benar-benar di disk sebelum `rename` menggantikan berkas lama. */
  async writeFile(path, data) {
    const handle = await open(path, constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC, 0o644);
    try {
      await handle.writeFile(data);
      await handle.sync();
    } finally {
      await handle.close();
    }
  },
  rename,
};

export function createProjectService(options: ProjectServiceOptions): ProjectService {
  const { db } = options;
  const now = options.now ?? (() => new Date());
  const genId = options.newId ?? (() => newId().toLowerCase());
  const io: ProjectIo = { ...defaultIo, ...options.io };
  const snapshotIntervalMs = options.snapshotIntervalMs ?? 2 * 60_000;

  /** Satu antrean per proyek: save/rename/snapshot tidak saling menimpa. */
  const queues = new Map<string, Promise<unknown>>();
  const serial = <T>(id: string, fn: () => Promise<T>): Promise<T> => {
    const prev = queues.get(id) ?? Promise.resolve();
    const result = prev.then(fn, fn);
    const tail = result.catch(() => undefined);
    queues.set(id, tail);
    void tail.then(() => queues.get(id) === tail && queues.delete(id));
    return result;
  };

  const row = (id: string) => {
    if (!ID_RE.test(id)) throw notFound();
    const found = db.select().from(projects).where(eq(projects.id, id)).get();
    if (!found) throw notFound();
    return found;
  };

  async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
    const tmp = `${file}.tmp`;
    try {
      await io.writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`);
      await io.rename(tmp, file);
    } catch (e) {
      await unlink(tmp).catch(() => undefined); // berkas lama tidak pernah disentuh sebelum rename berhasil
      throw e;
    }
  }

  async function readDoc(folder: string): Promise<ProjectDocumentData> {
    let text: string;
    try {
      text = await readFile(join(folder, PROJECT_FILE), 'utf8');
    } catch {
      throw new AppError('NOT_FOUND', 'error.project.fileMissing');
    }
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new AppError('SPEC_INVALID', 'error.project.corrupt');
    }
    const migrated = migrate(raw);
    if (!migrated.ok) {
      throw new AppError('SPEC_INVALID', migrated.code === 'SPEC_TOO_NEW' ? 'error.project.tooNew' : 'error.project.corrupt', false, migrated.message);
    }
    return migrated.doc;
  }

  const summaryOf = async (r: typeof projects.$inferSelect): Promise<ProjectSummaryData> => ({
    id: r.id,
    title: r.title,
    aspect: r.aspect as ProjectSummaryData['aspect'],
    durationSec: r.durationSec,
    themeId: r.themeId,
    ...(r.thumbPath && (await exists(join(r.path, POSTER))) ? { thumbUrl: `gerak-asset://${r.id}/${POSTER}` } : {}),
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    ...(r.lastOpenedAt ? { lastOpenedAt: r.lastOpenedAt } : {}),
  });

  const indexValues = (doc: ProjectDocumentData, folder: string, thumbPath: string | null) => ({
    id: doc.id,
    title: doc.meta.title,
    path: folder,
    aspect: doc.settings.aspect,
    durationSec: Math.round(framesToSec(totalFrames(doc), doc.settings.fps) * 100) / 100,
    themeId: doc.settings.themeId,
    thumbPath,
    createdAt: doc.meta.createdAt,
    updatedAt: doc.meta.updatedAt,
  });

  /** Menyalin project.json lama ke history/ (paling sering sekali per interval) dan memangkas ke MAX_SNAPSHOTS. */
  async function snapshot(folder: string): Promise<void> {
    const dir = join(folder, 'history');
    await mkdir(dir, { recursive: true });
    const files = (await readdir(dir)).filter((f) => /^snapshot-.*\.json$/.test(f)).sort();
    const last = files.at(-1);
    // Usia dari cap waktu di nama berkas (bukan mtime): deterministik dan memakai jam yang sama dengan service.
    const lastAt = last ? snapshotTime(last) : undefined;
    if (lastAt !== undefined && now().getTime() - lastAt < snapshotIntervalMs) return;
    const stamp = now().toISOString().replace(/[:.]/g, '-');
    await cp(join(folder, PROJECT_FILE), join(dir, `snapshot-${stamp}.json`));
    const all = [...files, `snapshot-${stamp}.json`];
    for (const old of all.slice(0, Math.max(0, all.length - MAX_SNAPSHOTS))) await rm(join(dir, old), { force: true });
  }

  async function scaffold(folder: string): Promise<void> {
    await mkdir(folder, { recursive: true });
    for (const sub of SUBDIRS) await mkdir(join(folder, sub), { recursive: true });
  }

  async function uniqueFolder(title: string, id: string): Promise<string> {
    const root = options.projectsDir();
    await mkdir(root, { recursive: true });
    return join(root, `${slugify(title)}-${id}`);
  }

  return {
    async list(query) {
      const q = query?.trim();
      const escaped = q?.replace(/[\\%_]/g, (c) => `\\${c}`);
      const rows = db
        .select()
        .from(projects)
        .where(escaped ? sql`${projects.title} LIKE ${`%${escaped}%`} ESCAPE '\\'` : undefined)
        // Belum pernah dibuka → di bawah; sisanya terbaru dulu.
        .orderBy(sql`${projects.lastOpenedAt} IS NULL`, desc(projects.lastOpenedAt), desc(projects.updatedAt), asc(projects.id))
        .all();
      const visible: ProjectSummaryData[] = [];
      for (const r of rows) {
        // Folder dihapus dari luar aplikasi: sembunyikan (indeks dibersihkan oleh T-034), jangan error.
        if (!(await exists(join(r.path, PROJECT_FILE)))) continue;
        visible.push(await summaryOf(r));
      }
      return visible;
    },

    async create(input) {
      const id = genId();
      const doc = createEmptyProject({
        id,
        title: input.title,
        aspect: input.aspect,
        themeId: input.themeId as ProjectDocumentData['settings']['themeId'],
        ...(input.brief !== undefined ? { brief: input.brief } : {}),
        ...(input.language !== undefined ? { language: input.language } : {}),
        ...(input.audience !== undefined ? { audience: input.audience } : {}),
        ...(input.fps !== undefined ? { fps: input.fps } : {}),
        now: now(),
      });
      const folder = await uniqueFolder(input.title, id);
      await scaffold(folder);
      try {
        await writeJsonAtomic(join(folder, PROJECT_FILE), doc);
      } catch (e) {
        await rm(folder, { recursive: true, force: true });
        throw e;
      }
      db.insert(projects).values({ ...indexValues(doc, folder, null), lastOpenedAt: now().toISOString() }).run();
      options.registerAssetRoot(id, folder);
      return doc;
    },

    async open(id) {
      const r = row(id);
      const doc = await readDoc(r.path);
      db.update(projects).set({ lastOpenedAt: now().toISOString() }).where(eq(projects.id, id)).run();
      options.registerAssetRoot(id, r.path);
      return doc;
    },

    save(id, input) {
      return serial(id, async () => {
        const r = row(id);
        if (input.id !== id) throw new AppError('VALIDATION', 'error.ipc.validation', false, 'doc.id tidak sama dengan id proyek');
        const savedAt = now().toISOString();
        const doc: ProjectDocumentData = { ...input, meta: { ...input.meta, updatedAt: savedAt } };
        const file = join(r.path, PROJECT_FILE);
        if (await exists(file)) await snapshot(r.path).catch((e) => options.log?.warn('[projects] snapshot gagal', e));
        await writeJsonAtomic(file, doc);
        db.update(projects).set(indexValues(doc, r.path, r.thumbPath)).where(eq(projects.id, id)).run();
        return { savedAt };
      });
    },

    rename(id, title) {
      return serial(id, async () => {
        const r = row(id);
        const doc = await readDoc(r.path);
        const next: ProjectDocumentData = { ...doc, meta: { ...doc.meta, title, updatedAt: now().toISOString() } };
        await writeJsonAtomic(join(r.path, PROJECT_FILE), next);
        db.update(projects).set({ title, updatedAt: next.meta.updatedAt }).where(eq(projects.id, id)).run();
        return summaryOf(row(id));
      });
    },

    async duplicate(id) {
      const source = row(id);
      const doc = await readDoc(source.path);
      const newProjectId = genId();
      const stamp = now().toISOString();
      const title = `${doc.meta.title} (${options.copySuffix?.() ?? 'salinan'})`.slice(0, 120);
      const copy: ProjectDocumentData = { ...doc, id: newProjectId, meta: { ...doc.meta, title, createdAt: stamp, updatedAt: stamp } };
      const folder = await uniqueFolder(title, newProjectId);
      await scaffold(folder);
      try {
        // Aset, audio, dan thumbnail ikut; riwayat dan hasil render milik proyek asal tidak.
        for (const sub of ['assets', 'audio', 'thumbs']) {
          if (await exists(join(source.path, sub))) await cp(join(source.path, sub), join(folder, sub), { recursive: true });
        }
        // Persetujuan menjalankan kode ikut salinan: duplikat proyek impor yang belum disetujui tidak boleh menjadi tepercaya.
        if (!(await readCodeTrust(source.path))) await writeCodeTrust(folder, false);
        await writeJsonAtomic(join(folder, PROJECT_FILE), copy);
      } catch (e) {
        await rm(folder, { recursive: true, force: true });
        throw e;
      }
      const hasThumb = await exists(join(folder, POSTER));
      db.insert(projects).values({ ...indexValues(copy, folder, hasThumb ? POSTER : null), lastOpenedAt: null }).run();
      options.registerAssetRoot(newProjectId, folder);
      return summaryOf(row(newProjectId));
    },

    delete(id) {
      return serial(id, async () => {
        const r = row(id);
        if (await exists(r.path)) {
          try {
            await options.trash(r.path);
          } catch (e) {
            options.log?.warn('[projects] gagal memindahkan ke tempat sampah', basename(r.path), e instanceof Error ? e.name : 'error');
            throw new AppError('UNKNOWN', 'error.project.trashFailed');
          }
        }
        db.delete(projects).where(eq(projects.id, id)).run();
        options.unregisterAssetRoot(id);
      });
    },

    async listSnapshots(id) {
      const r = row(id);
      const dir = join(r.path, 'history');
      let files: string[] = [];
      try {
        files = (await readdir(dir)).filter((f) => snapshotTime(f) !== undefined).sort().reverse();
      } catch {
        return [];
      }
      let labels: Record<string, string> = {};
      try {
        labels = JSON.parse(await readFile(join(dir, 'labels.json'), 'utf8')) as Record<string, string>;
      } catch {
        labels = {};
      }
      const out: ProjectSnapshotSummaryData[] = [];
      for (const f of files) {
        const ms = snapshotTime(f);
        if (ms === undefined) continue;
        let sceneCount = 0;
        try {
          const parsed = JSON.parse(await readFile(join(dir, f), 'utf8')) as { scenes?: unknown[] };
          sceneCount = Array.isArray(parsed.scenes) ? parsed.scenes.length : 0;
        } catch {
          sceneCount = 0;
        }
        out.push({
          id: f,
          createdAt: new Date(ms).toISOString(),
          sceneCount,
          ...(labels[f] ? { label: labels[f] } : {}),
        });
      }
      return out;
    },

    createSnapshot(id, opts) {
      return serial(id, async () => {
        const r = row(id);
        const dir = join(r.path, 'history');
        await mkdir(dir, { recursive: true });
        if (opts?.doc) {
          if (opts.doc.id !== id) throw new AppError('VALIDATION', 'error.ipc.validation', false, 'doc.id tidak cocok');
          const savedDoc: ProjectDocumentData = { ...opts.doc, meta: { ...opts.doc.meta, updatedAt: now().toISOString() } };
          await writeJsonAtomic(join(r.path, PROJECT_FILE), savedDoc);
          db.update(projects).set(indexValues(savedDoc, r.path, r.thumbPath)).where(eq(projects.id, id)).run();
        }
        const docToSnap = opts?.doc ?? (await readDoc(r.path));
        let stampMs = now().getTime();
        let fileName = `snapshot-${new Date(stampMs).toISOString().replace(/[:.]/g, '-')}.json`;
        while (await exists(join(dir, fileName))) {
          stampMs += 1;
          fileName = `snapshot-${new Date(stampMs).toISOString().replace(/[:.]/g, '-')}.json`;
        }
        await writeJsonAtomic(join(dir, fileName), docToSnap);
        if (opts?.label?.trim()) {
          let labels: Record<string, string> = {};
          try {
            labels = JSON.parse(await readFile(join(dir, 'labels.json'), 'utf8')) as Record<string, string>;
          } catch {
            labels = {};
          }
          labels[fileName] = opts.label.trim().slice(0, 80);
          await writeJsonAtomic(join(dir, 'labels.json'), labels);
        }
        const files = (await readdir(dir)).filter((f) => snapshotTime(f) !== undefined).sort();
        for (const old of files.slice(0, Math.max(0, files.length - MAX_SNAPSHOTS))) {
          await rm(join(dir, old), { force: true });
        }
        return {
          id: fileName,
          createdAt: new Date(stampMs).toISOString(),
          sceneCount: docToSnap.scenes.length,
          ...(opts?.label?.trim() ? { label: opts.label.trim().slice(0, 80) } : {}),
        };
      });
    },

    restoreSnapshot(id, snapshotId) {
      return serial(id, async () => {
        if (snapshotTime(snapshotId) === undefined) {
          throw new AppError('VALIDATION', 'error.ipc.validation', false, 'ID snapshot tidak valid');
        }
        const r = row(id);
        const snapPath = join(r.path, 'history', snapshotId);
        if (!(await exists(snapPath))) {
          throw new AppError('NOT_FOUND', 'error.project.notFound');
        }
        // Simpan kondisi saat ini ke history dulu sebelum menimpa agar aman.
        const projectFile = join(r.path, PROJECT_FILE);
        if (await exists(projectFile)) {
          const curDir = join(r.path, 'history');
          await mkdir(curDir, { recursive: true });
          let backupMs = now().getTime();
          let backupName = `snapshot-${new Date(backupMs).toISOString().replace(/[:.]/g, '-')}.json`;
          while (await exists(join(curDir, backupName))) {
            backupMs += 1;
            backupName = `snapshot-${new Date(backupMs).toISOString().replace(/[:.]/g, '-')}.json`;
          }
          await cp(projectFile, join(curDir, backupName));
        }
        const raw = JSON.parse(await readFile(snapPath, 'utf8')) as unknown;
        const migrated = migrate(raw);
        if (!migrated.ok) {
          throw new AppError('SPEC_INVALID', 'error.project.corrupt', false, migrated.message);
        }
        const restored: ProjectDocumentData = {
          ...migrated.doc,
          id,
          meta: { ...migrated.doc.meta, updatedAt: now().toISOString() },
        };
        await writeJsonAtomic(projectFile, restored);
        db.update(projects).set(indexValues(restored, r.path, r.thumbPath)).where(eq(projects.id, id)).run();
        return restored;
      });
    },

    setThumbnail(id, jpeg) {
      return serial(id, async () => {
        const r = row(id);
        const file = join(r.path, POSTER);
        await mkdir(join(r.path, 'thumbs'), { recursive: true });
        const tmp = `${file}.tmp`;
        try {
          await io.writeFile(tmp, jpeg);
          await io.rename(tmp, file);
        } catch (e) {
          await unlink(tmp).catch(() => undefined);
          throw e;
        }
        db.update(projects).set({ thumbPath: POSTER }).where(eq(projects.id, id)).run();
      });
    },

    async folderOf(id) {
      return row(id).path;
    },

    async rebuildIndex() {
      let names: string[];
      try {
        names = (await readdir(options.projectsDir(), { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name).sort();
      } catch {
        return { found: 0, skipped: 0 };
      }
      const seen = new Set<string>();
      let found = 0;
      let skipped = 0;
      for (const name of names) {
        const folder = join(options.projectsDir(), name);
        if (!(await exists(join(folder, PROJECT_FILE)))) continue; // folder lain (bukan proyek): bukan "dilewati"
        let doc: ProjectDocumentData;
        try {
          doc = await readDoc(folder);
        } catch (e) {
          options.log?.warn('[projects] indeks: proyek dilewati (tidak terbaca)', name, e instanceof AppError ? e.userMessage : 'error');
          skipped += 1;
          continue;
        }
        if (!ID_RE.test(doc.id) || seen.has(doc.id)) {
          // Id tak valid untuk protokol aset, atau folder hasil salin manual yang kembar: yang pertama menang.
          options.log?.warn('[projects] indeks: id tidak valid/kembar, dilewati', name);
          skipped += 1;
          continue;
        }
        seen.add(doc.id);
        const thumb = (await exists(join(folder, POSTER))) ? POSTER : null;
        const values = indexValues(doc, folder, thumb);
        db.delete(projects).where(sql`${projects.path} = ${folder} AND ${projects.id} <> ${doc.id}`).run();
        if (db.select({ id: projects.id }).from(projects).where(eq(projects.id, doc.id)).get()) {
          db.update(projects).set({ ...values, id: undefined }).where(eq(projects.id, doc.id)).run();
        } else {
          db.insert(projects).values({ ...values, lastOpenedAt: null }).run();
        }
        options.registerAssetRoot(doc.id, folder);
        found += 1;
      }
      return { found, skipped };
    },

    registerRoots() {
      for (const r of db.select({ id: projects.id, path: projects.path }).from(projects).all()) {
        if (ID_RE.test(r.id)) options.registerAssetRoot(r.id, r.path);
      }
    },
  };
}
