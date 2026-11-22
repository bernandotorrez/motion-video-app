import { contextBridge } from 'electron';

/**
 * Preload jendela offscreen render (T-087). Satu-satunya yang diekspos ke halaman runtime adalah jembatan perintah:
 * halaman mendaftarkan penangannya (`register`), main memanggil `load(doc)` dan `seek(frame)` lewat `executeJavaScript`.
 * `seek(frame)` selesai (resolve) HANYA saat frame itu siap digambar: aset termuat, font siap, dua kali paint selesai.
 * Tidak ada akses ke ipcRenderer, Node, atau API aplikasi.
 */
export interface RenderHandlers {
  load(doc: unknown): Promise<void>;
  seek(frame: number): Promise<void>;
}

let handlers: RenderHandlers | undefined;

const need = (): RenderHandlers => {
  if (!handlers) throw new Error('Runtime render belum siap');
  return handlers;
};

contextBridge.exposeInMainWorld('gerakRender', {
  /** Dipanggil halaman runtime sekali setelah terpasang. */
  register(next: RenderHandlers): void {
    handlers = next;
  },
  isReady: (): boolean => handlers !== undefined,
  load: (doc: unknown): Promise<void> => need().load(doc),
  seek: (frame: number): Promise<void> => need().seek(frame),
});
