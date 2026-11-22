import type { ProjectDocumentData, SceneData, TransitionData } from '@gerak/scene-spec';

type Timed = Pick<ProjectDocumentData, 'scenes'>;

export interface TimelineIndex {
  /** Frame awal tiap adegan (kumulatif, tanpa tumpang tindih). */
  starts: readonly number[];
  total: number;
}

export function buildTimeline(doc: Timed): TimelineIndex {
  const starts: number[] = [];
  let at = 0;
  for (const scene of doc.scenes) {
    starts.push(at);
    at += scene.durationInFrames;
  }
  return { starts, total: at };
}

export interface ActiveTransition {
  type: TransitionData['type'];
  direction: TransitionData['direction'];
  matchElement: string | undefined;
  /** Panjang transisi (frame), sudah dijepit ke durasi adegan masuk. */
  duration: number;
  /** 0 di frame pertama adegan masuk, mendekati 1 di akhir; frame sesudahnya tidak lagi bertransisi. */
  progress: number;
  /**
   * Adegan keluar, atau `undefined` bila ini adegan pertama (transisi "dari warna", mis. dip-to-color).
   * Adegan keluar TERUS berjalan: `sceneFrame` = durasinya + frame lokal adegan masuk (melewati akhirnya).
   * Animasi elemen menahan keadaan akhir, sedangkan ambient (ombak, partikel) berlanjut tanpa membeku.
   */
  outgoing: { sceneIndex: number; scene: SceneData; sceneFrame: number } | undefined;
}

export interface ResolvedFrame {
  /** Frame global yang diminta, sudah dijepit ke [0, total-1]. */
  frame: number;
  clamped: boolean;
  sceneIndex: number;
  scene: SceneData;
  /** Frame lokal di adegan aktif (0..durasi-1). */
  sceneFrame: number;
  /** 0..1 sepanjang adegan. */
  sceneProgress: number;
  transition: ActiveTransition | undefined;
}

/** Indeks adegan yang memuat `frame` (pencarian biner). Frame harus dalam [0, total-1]. */
function findScene(starts: readonly number[], frame: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid]! <= frame) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export interface ResolveFrameOptions {
  /** Pertahankan pecahan frame untuk sub-frame sampling (motion blur saat ekspor). Bawaan `false` (dibulatkan ke bawah). */
  fractional?: boolean;
}

/**
 * Frame global → adegan aktif, frame lokal, dan status transisi. Murni: hanya bergantung pada dokumen dan
 * nomor frame. Mengembalikan `undefined` bila proyek belum punya adegan.
 */
export function resolveFrame(
  doc: Timed,
  frame: number,
  index: TimelineIndex = buildTimeline(doc),
  options?: ResolveFrameOptions,
): ResolvedFrame | undefined {
  if (doc.scenes.length === 0 || index.total === 0) return undefined;
  const raw = options?.fractional ? frame : Math.floor(frame);
  const f = Math.min(index.total - 1, Math.max(0, raw));
  const sceneIndex = findScene(index.starts, Math.floor(f));
  const scene = doc.scenes[sceneIndex]!;
  const sceneFrame = f - index.starts[sceneIndex]!;

  let transition: ActiveTransition | undefined;
  const spec = scene.transitionIn;
  if (spec && spec.type !== 'cut' && spec.duration > 0) {
    const duration = Math.min(spec.duration, scene.durationInFrames);
    if (sceneFrame < duration) {
      const prev = sceneIndex > 0 ? doc.scenes[sceneIndex - 1] : undefined;
      transition = {
        type: spec.type,
        direction: spec.direction,
        matchElement: spec.matchElement,
        duration,
        progress: sceneFrame / duration,
        outgoing: prev ? { sceneIndex: sceneIndex - 1, scene: prev, sceneFrame: prev.durationInFrames + sceneFrame } : undefined,
      };
    }
  }

  return {
    frame: f,
    clamped: f !== raw,
    sceneIndex,
    scene,
    sceneFrame,
    sceneProgress: scene.durationInFrames > 1 ? sceneFrame / (scene.durationInFrames - 1) : 1,
    transition,
  };
}
