/** Kontrak engine ↔ penyedia runtime elemen `code` (spec custom-code-scene §5.3). Engine tidak tahu iframe/Worker. */
export interface CodeDrawRequest {
  elementId: string;
  mode: 'svg' | 'canvas';
  source: string;
  sourceHash: string;
  /** Frame lokal elemen (0 = saat elemen mulai); boleh pecahan (sub-frame motion blur). */
  frame: number;
  t: number;
  p: number;
  fps: number;
  /** Ukuran kanvas dalam piksel keluaran (sudah dijepit ke 4096). */
  w: number;
  h: number;
  /** Piksel per unit kanvas. */
  u: number;
  seed: number;
  props: Record<string, number | string | boolean>;
}

export type CodeDrawResult =
  | { kind: 'svg'; markup: string }
  | { kind: 'bitmap'; bitmap: ImageBitmap }
  | { kind: 'error'; phase: 'compile' | 'draw' | 'determinism' | 'timeout'; message: string };

export interface CodeRunner {
  /** Hasil untuk permintaan persis ini bila sudah ada; bila belum, memulai permintaan dan memanggil `done` sekali saat selesai. */
  draw(req: CodeDrawRequest, done: () => void): CodeDrawResult | undefined;
  /** Tanpa efek samping (dipakai saat render React): hasil yang sudah ada untuk permintaan persis ini. */
  peek(req: CodeDrawRequest): CodeDrawResult | undefined;
  /** Hasil terakhir yang berhasil untuk elemen + sourceHash (preview menampilkannya selama menunggu). */
  last(elementId: string, sourceHash: string): CodeDrawResult | undefined;
  subscribe(listener: () => void): () => void;
}

/** FNV-1a 64-bit (dua lajur 32-bit) dalam hex: kunci cache sumber, murni dan deterministik. */
export function codeSourceHash(source: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0xcbf29ce4;
  for (let i = 0; i < source.length; i++) {
    const c = source.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x0100019b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}
