import type { CriticRenderFramesFn } from '@gerak/ai';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import { createRenderWindow } from '../windows/renderWindow';

export interface CriticCaptureWindow {
  load(doc: ProjectDocumentData): Promise<void>;
  seek(frame: number): Promise<void>;
  capturePng(): Promise<Buffer>;
  dispose(): void;
}

/** Menghitung ukuran jendela CRITIC selebar `width` px dengan tinggi genap mengikuti rasio proyek. */
export function criticFrameSize(doc: ProjectDocumentData, width: number): { width: number; height: number } {
  const safeW = Math.max(16, Math.round(width));
  const rawH = Math.round((safeW * doc.settings.height) / Math.max(1, doc.settings.width));
  const height = Math.max(16, rawH + (rawH % 2));
  return { width: safeW, height };
}

export function createCriticFrameRenderer(
  openWindow: (size: { width: number; height: number }) => Promise<CriticCaptureWindow> = (s) => createRenderWindow(s),
): CriticRenderFramesFn {
  return async (doc, frames, width, signal) => {
    signal?.throwIfAborted();
    const size = criticFrameSize(doc, width);
    const win = await openWindow(size);
    try {
      signal?.throwIfAborted();
      await win.load(doc);
      const out: Buffer[] = [];
      for (const frame of frames) {
        signal?.throwIfAborted();
        await win.seek(frame);
        out.push(await win.capturePng());
      }
      return out;
    } finally {
      win.dispose();
    }
  };
}

export const renderCriticFrames: CriticRenderFramesFn = createCriticFrameRenderer();
