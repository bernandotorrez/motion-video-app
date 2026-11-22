import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { AssetRefData } from '@gerak/scene-spec';
import { lottieHasExternalAssets, SIZE_LIMITS, sniff, type Sniffed } from './sniff';

export type ImportOutcome =
  | { ok: true; ref: AssetRefData; duplicate: boolean }
  | { ok: false; name: string; /** Kunci i18n. */ reason: string };

export interface AssetServiceOptions {
  /** Folder proyek dari id (melempar NOT_FOUND bila tidak ada). */
  folderOf: (projectId: string) => Promise<string>;
  /** Sanitasi SVG (DOMPurify). Melempar bila hasilnya bukan SVG. */
  sanitizeSvg: (markup: string) => Promise<string>;
  /** Thumbnail PNG untuk gambar raster (nativeImage); undefined = tanpa thumbnail. */
  makeThumbnail?: (bytes: Uint8Array, kind: Sniffed['kind']) => Promise<Uint8Array | undefined>;
  log?: { warn(...a: unknown[]): void };
}

export interface AssetService {
  /** Impor dari path yang dipilih pengguna lewat dialog native di main (renderer tidak pernah memberi path). */
  importFiles(projectId: string, paths: readonly string[]): Promise<ImportOutcome[]>;
  /** Impor dari byte (drag-and-drop/clipboard): renderer memberi isi, bukan path. */
  importBytes(projectId: string, name: string, bytes: Uint8Array): Promise<ImportOutcome>;
}

const exists = (p: string) => stat(p).then(() => true, () => false);
const withoutControl = (t: string) => [...t].filter((c) => c.charCodeAt(0) >= 32).join('');
const cleanName = (n: string) => withoutControl(basename(n.replace(/\\/g, '/'))).slice(0, 200) || 'tanpa-nama';

async function writeAtomic(file: string, data: Uint8Array): Promise<void> {
  const tmp = `${file}.tmp`;
  try {
    await writeFile(tmp, data);
    await rename(tmp, file);
  } catch (e) {
    await unlink(tmp).catch(() => undefined);
    throw e;
  }
}

export function createAssetService(options: AssetServiceOptions): AssetService {
  async function importOne(folder: string, name: string, input: Uint8Array): Promise<ImportOutcome> {
    const displayName = cleanName(name);
    const reject = (reason: string): ImportOutcome => ({ ok: false, name: displayName, reason });

    const type = sniff(input);
    if (!type) return reject('error.asset.unsupported');
    if (input.byteLength > SIZE_LIMITS[type.kind]) return reject('error.asset.tooLarge');

    let bytes = input;
    if (type.kind === 'svg') {
      try {
        bytes = new TextEncoder().encode(await options.sanitizeSvg(new TextDecoder('utf-8').decode(input)));
      } catch {
        return reject('error.asset.unsafeSvg');
      }
    } else if (type.kind === 'lottie' && lottieHasExternalAssets(input)) {
      return reject('error.asset.lottieExternal');
    }

    // Alamat konten: hash dari byte yang BENAR-BENAR disimpan (SVG: setelah sanitasi).
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const rel = `assets/${sha256}.${type.ext}`;
    const file = join(folder, rel);
    await mkdir(join(folder, 'assets'), { recursive: true });
    const duplicate = await exists(file);
    if (!duplicate) await writeAtomic(file, bytes);

    if (type.kind === 'image' && options.makeThumbnail) {
      const thumb = join(folder, 'thumbs', `asset-${sha256}.png`);
      if (!(await exists(thumb))) {
        try {
          const png = await options.makeThumbnail(bytes, type.kind);
          if (png) {
            await mkdir(join(folder, 'thumbs'), { recursive: true });
            await writeAtomic(thumb, png);
          }
        } catch (e) {
          options.log?.warn('[assets] thumbnail gagal', e instanceof Error ? e.name : 'error'); // bukan alasan menolak impor
        }
      }
    }

    return {
      ok: true,
      duplicate,
      ref: { id: `a-${sha256.slice(0, 12)}`, kind: type.kind, path: rel, sha256, bytes: bytes.byteLength, name: displayName },
    };
  }

  return {
    async importFiles(projectId, paths) {
      const folder = await options.folderOf(projectId);
      const outcomes: ImportOutcome[] = [];
      for (const path of paths) {
        const name = cleanName(path);
        try {
          const info = await lstat(path);
          // Symlink/perangkat/folder ditolak: pengguna memilih berkas biasa. Ukuran dicek sebelum dibaca ke memori.
          if (!info.isFile()) {
            outcomes.push({ ok: false, name, reason: 'error.asset.notFile' });
            continue;
          }
          if (info.size > Math.max(...Object.values(SIZE_LIMITS))) {
            outcomes.push({ ok: false, name, reason: 'error.asset.tooLarge' });
            continue;
          }
          outcomes.push(await importOne(folder, name, await readFile(path)));
        } catch (e) {
          options.log?.warn('[assets] impor gagal', name, e instanceof Error ? e.name : 'error');
          outcomes.push({ ok: false, name, reason: 'error.asset.readFailed' });
        }
      }
      return outcomes;
    },

    async importBytes(projectId, name, bytes) {
      return importOne(await options.folderOf(projectId), name, bytes);
    },
  };
}
