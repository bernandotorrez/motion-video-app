import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deriveTags, partsFromSvg, userPropToLibraryItem, type LibraryItem, type LibraryPart } from '@gerak/ai';
import { AppError } from '@gerak/ipc-contract';
import { isUnsafeSvgMarkup } from '@gerak/scene-spec';

export const MAX_USER_PROPS = 500;
export const MAX_USER_SVG_BYTES = 64 * 1024;

export interface UserPropEntry {
  id: string;
  description: string;
  tags: { id: string[]; en: string[] };
  parts: LibraryPart[];
  source: 'ai' | 'import';
  model?: string;
  createdAt: string;
  bytes: number;
}

export interface SaveUserPropInput {
  svg: string;
  description: string;
  tags?: readonly string[];
  source: 'ai' | 'import';
  model?: string | undefined;
}

export interface UserLibrary {
  /** Terbaru dulu. */
  entries(): Promise<UserPropEntry[]>;
  /** Untuk indeks pencarian T-150. */
  items(): Promise<LibraryItem[]>;
  svgOf(id: string): Promise<string | undefined>;
  /** Idempoten menurut isi SVG: menyimpan yang sama dua kali menghasilkan id yang sama (deskripsi/tag baru memperbarui metadata). */
  save(input: SaveUserPropInput): Promise<{ entry: UserPropEntry; duplicate: boolean }>;
  remove(id: string): Promise<void>;
}

export interface UserLibraryOptions {
  dir: string;
  now?: () => Date;
  log?: { warn(...a: unknown[]): void };
}

const slug = (text: string) =>
  text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'prop';
const ID = /^user\/[a-z0-9-]+$/;

async function writeAtomic(file: string, data: string): Promise<void> {
  const tmp = `${file}.tmp`;
  try {
    await writeFile(tmp, data);
    await rename(tmp, file);
  } catch (e) {
    await unlink(tmp).catch(() => undefined);
    throw e;
  }
}

/**
 * Pustaka Saya: prop SVG milik pengguna di `userData/library` (`index.json` + `props/<id>.svg`). Hanya indeks yang
 * dibaca saat mencari; operasi tulis diserialkan dan atomik (tmp + rename). Indeks rusak dipindah ke `index.rusak.json`
 * dan pustaka dianggap kosong (SVG di disk tidak dihapus).
 */
export function createUserLibrary(options: UserLibraryOptions): UserLibrary {
  const indexFile = join(options.dir, 'index.json');
  const propFile = (id: string) => join(options.dir, 'props', `${id.slice('user/'.length)}.svg`);
  const now = options.now ?? (() => new Date());
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  };

  async function load(): Promise<UserPropEntry[]> {
    let raw: string;
    try {
      raw = await readFile(indexFile, 'utf8');
    } catch (e) {
      if ((e as { code?: string }).code === 'ENOENT') return [];
      throw e;
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('bukan array');
      return parsed.filter((e): e is UserPropEntry => typeof e === 'object' && e !== null && typeof (e as UserPropEntry).id === 'string' && ID.test((e as UserPropEntry).id) && typeof (e as UserPropEntry).description === 'string');
    } catch {
      await rename(indexFile, join(options.dir, 'index.rusak.json')).catch(() => undefined);
      options.log?.warn('[library] index.json rusak dipindah ke index.rusak.json');
      return [];
    }
  }
  const store = async (entries: UserPropEntry[]) => {
    await mkdir(join(options.dir, 'props'), { recursive: true });
    await writeAtomic(indexFile, JSON.stringify(entries, null, 2));
  };
  const sorted = (entries: UserPropEntry[]) => [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));

  return {
    entries: () => serial(async () => sorted(await load())),
    items: () => serial(async () => (await load()).map((e) => userPropToLibraryItem(e))),
    svgOf: (id) =>
      serial(async () => {
        if (!ID.test(id)) return undefined;
        try {
          return await readFile(propFile(id), 'utf8');
        } catch {
          return undefined;
        }
      }),
    save: (input) =>
      serial(async () => {
        const bytes = new TextEncoder().encode(input.svg).length;
        if (!/<svg[\s>]/i.test(input.svg)) throw new AppError('VALIDATION', 'error.library.notSvg');
        if (bytes > MAX_USER_SVG_BYTES) throw new AppError('VALIDATION', 'error.library.tooLarge');
        if (isUnsafeSvgMarkup(input.svg)) throw new AppError('VALIDATION', 'error.library.unsafeSvg');
        const description = input.description.trim().slice(0, 300);
        const hash = createHash('sha256').update(input.svg).digest('hex').slice(0, 8);
        const id = `user/${slug(description)}-${hash}`;
        const entries = await load();
        const tags = deriveTags(description, input.tags);
        const existing = entries.find((e) => e.id === id);
        if (existing) {
          Object.assign(existing, { description, tags });
          await store(entries);
          return { entry: existing, duplicate: true };
        }
        if (entries.length >= MAX_USER_PROPS) throw new AppError('VALIDATION', 'error.library.full');
        const entry: UserPropEntry = { id, description, tags, parts: partsFromSvg(input.svg), source: input.source, ...(input.model ? { model: input.model } : {}), createdAt: now().toISOString(), bytes };
        // SVG ditulis lebih dulu: indeks tidak boleh menunjuk berkas yang belum ada.
        await mkdir(join(options.dir, 'props'), { recursive: true });
        await writeAtomic(propFile(id), input.svg);
        await store([...entries, entry]);
        return { entry, duplicate: false };
      }),
    remove: (id) =>
      serial(async () => {
        if (!ID.test(id)) return;
        const entries = await load();
        if (!entries.some((e) => e.id === id)) return;
        await store(entries.filter((e) => e.id !== id));
        await unlink(propFile(id)).catch(() => undefined);
      }),
  };
}
