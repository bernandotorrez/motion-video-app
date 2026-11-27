import { join } from 'node:path';
import { BrowserWindow, session } from 'electron';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import { installAssetProtocolOn } from '../protocol/assetProtocol';
import { installSandboxProtocolOn } from '../protocol/sandboxProtocol';
import { entryTarget } from './entries';
import { isAllowedRenderRequest } from './renderPolicy';

export interface RenderWindowOptions {
  /** Ukuran keluaran persis (piksel). Bitmap hasil capture selalu berukuran ini, juga di layar HiDPI. */
  width: number;
  height: number;
  /** Pembeda partisi (satu session terisolasi per jendela). Default acak. */
  id?: string;
}

export interface CapturedFrame {
  width: number;
  height: number;
  /** Piksel mentah BGRA, `width × height × 4` byte (siap untuk `ffmpeg -pix_fmt bgra`). */
  bitmap: Buffer;
}

export interface RenderWindow {
  readonly window: BrowserWindow;
  readonly width: number;
  readonly height: number;
  /** Memuat dokumen ke runtime dan menunggu aset siap. */
  load(doc: ProjectDocumentData): Promise<void>;
  /** Pindah ke frame global; selesai saat frame itu benar-benar siap digambar (aset, font, dua paint). */
  seek(frame: number): Promise<void>;
  capture(): Promise<CapturedFrame>;
  /** Frame saat ini sebagai JPEG (thumbnail/poster). `quality` 1–100. */
  captureJpeg(quality?: number): Promise<Buffer>;
  /** Frame saat ini sebagai PNG tanpa kehilangan (evaluasi CRITIC). */
  capturePng(): Promise<Buffer>;
  dispose(): void;
}

const MAX_SIZE = 8192;
const READY_TIMEOUT_MS = 15_000;

const validSize = (n: number) => Number.isInteger(n) && n >= 16 && n <= MAX_SIZE;
let counter = 0;

/**
 * Jendela offscreen untuk menggambar frame (docs/02 §4/§7): `offscreen`, tak terlihat, ukuran konten persis target,
 * device scale 1 (tidak terpengaruh HiDPI), session terisolasi tanpa jaringan (hanya `gerak-asset://` dan halaman runtime
 * sendiri), tanpa izin perangkat. Dikendalikan lewat preload `render.ts` (`seek(frame)` → siap).
 */
export async function createRenderWindow(options: RenderWindowOptions): Promise<RenderWindow> {
  const { width, height } = options;
  if (!validSize(width) || !validSize(height)) throw new RangeError(`Ukuran render tidak valid: ${width}×${height}`);

  const partition = `render-${options.id ?? `${process.pid}-${(counter += 1)}-${Math.random().toString(36).slice(2, 8)}`}`;
  const ses = session.fromPartition(partition); // tanpa awalan `persist:` → hanya di memori
  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  const devOrigin = devUrl ? new URL(devUrl).origin : undefined;
  ses.webRequest.onBeforeRequest((details, callback) => callback({ cancel: !isAllowedRenderRequest(details.url, devOrigin) }));
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
  installAssetProtocolOn(ses);
  installSandboxProtocolOn(ses);

  const win = new BrowserWindow({
    width,
    height,
    useContentSize: true,
    show: false,
    frame: false,
    resizable: false,
    backgroundColor: '#000000',
    webPreferences: {
      offscreen: true,
      partition,
      preload: join(__dirname, '../preload/render.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      navigateOnDragDrop: false,
      spellcheck: false,
      // Jendela tak terlihat tidak boleh dikecilkan kerjanya oleh Chromium: frame harus tergambar tepat saat diminta.
      backgroundThrottling: false,
    },
  });
  const wc = win.webContents;
  let dead = false;
  wc.on('render-process-gone', () => {
    dead = true;
  });
  const alive = () => {
    if (dead || win.isDestroyed()) throw new Error('Jendela render sudah ditutup atau prosesnya berhenti');
  };

  // Device scale 1 + zoom 1: ukuran bitmap = ukuran viewport persis walau layar pengguna Retina/HiDPI.
  const fixScale = () => {
    wc.setZoomFactor(1);
    wc.enableDeviceEmulation({
      screenPosition: 'desktop',
      screenSize: { width, height },
      viewPosition: { x: 0, y: 0 },
      viewSize: { width, height },
      deviceScaleFactor: 1,
      scale: 1,
    });
  };
  // `enableDeviceEmulation` SEBELUM halaman termuat menjatuhkan proses (SIGSEGV di Electron 45): pasang setelah muat.
  wc.on('did-finish-load', fixScale);
  wc.setFrameRate(30);

  const target = entryTarget('render-runtime');
  if ('url' in target) await win.loadURL(target.url);
  else await win.loadFile(target.file);
  fixScale();

  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (!(await wc.executeJavaScript('window.gerakRender?.isReady() === true', false) as boolean)) {
    alive();
    if (Date.now() > deadline) {
      win.destroy();
      throw new Error('Runtime render tidak siap');
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }

  return {
    window: win,
    width,
    height,
    async load(doc) {
      alive();
      await wc.executeJavaScript(`window.gerakRender.load(${JSON.stringify(doc)})`, false);
    },
    async seek(frame) {
      alive();
      if (!Number.isFinite(frame) || frame < 0) throw new RangeError(`Frame tidak valid: ${frame}`);
      await wc.executeJavaScript(`window.gerakRender.seek(${frame})`, false);
    },
    async capture() {
      alive();
      const image = await wc.capturePage();
      const size = image.getSize();
      if (size.width !== width || size.height !== height) throw new Error(`Ukuran bitmap ${size.width}×${size.height} tidak sama dengan target ${width}×${height}`);
      const bitmap = image.toBitmap();
      if (bitmap.length !== width * height * 4) throw new Error(`Panjang bitmap ${bitmap.length} tidak sesuai ${width}×${height}×4`);
      return { width: size.width, height: size.height, bitmap };
    },
    async captureJpeg(quality = 80) {
      alive();
      const image = await wc.capturePage();
      const size = image.getSize();
      if (size.width !== width || size.height !== height) throw new Error(`Ukuran bitmap ${size.width}×${size.height} tidak sama dengan target ${width}×${height}`);
      return image.toJPEG(Math.min(100, Math.max(1, Math.round(quality))));
    },
    async capturePng() {
      alive();
      const image = await wc.capturePage();
      const size = image.getSize();
      if (size.width !== width || size.height !== height) throw new Error(`Ukuran bitmap ${size.width}×${size.height} tidak sama dengan target ${width}×${height}`);
      return image.toPNG();
    },
    dispose() {
      if (!win.isDestroyed()) win.destroy();
    },
  };
}
