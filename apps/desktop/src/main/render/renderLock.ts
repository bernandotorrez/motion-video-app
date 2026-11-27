import { readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface RenderLock {
  release(): Promise<void>;
}

const LOCK_FILE = '.render.lock';

const processAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    // EPERM = prosesnya ada tetapi milik pengguna lain.
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};

/**
 * Kunci "satu ekspor per proyek" yang berlaku lintas proses (Studio dan mode `--mcp` berbagi folder proyek dan folder
 * kerja `renders/.work-*`; dua ekspor sekaligus akan saling menghapus bingkai). Berkas dibuat eksklusif (`wx`);
 * pemegang yang prosesnya sudah mati atau berkas rusak dianggap basi dan diambil alih. `undefined` = sedang dipakai.
 */
export async function acquireRenderLock(rendersDir: string, jobId: string, deps: { alive?: (pid: number) => boolean; pid?: number } = {}): Promise<RenderLock | undefined> {
  const alive = deps.alive ?? processAlive;
  const myPid = deps.pid ?? process.pid;
  const path = join(rendersDir, LOCK_FILE);
  const body = JSON.stringify({ pid: myPid, jobId });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await writeFile(path, body, { flag: 'wx' });
      return {
        async release() {
          const current = await readFile(path, 'utf8').catch(() => undefined);
          if (current === undefined) return;
          let holder: { jobId?: unknown } = {};
          try {
            holder = JSON.parse(current) as { jobId?: unknown };
          } catch {
            /* rusak: bukan milik kita */
          }
          if (holder.jobId === jobId) await unlink(path).catch(() => undefined);
        },
      };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    }
    const holder = await readFile(path, 'utf8').then(
      (t) => {
        try {
          return JSON.parse(t) as { pid?: unknown };
        } catch {
          return undefined;
        }
      },
      () => undefined,
    );
    // Kunci berpid proses ini yang bukan milik job kita adalah sisa (ekspor dalam proses ini dijaga peta job di RenderService):
    // pid yang terpakai ulang tidak boleh memblokir ekspor selamanya.
    if (typeof holder?.pid === 'number' && holder.pid !== myPid && alive(holder.pid)) return undefined;
    await unlink(path).catch(() => undefined);
  }
  return undefined;
}
