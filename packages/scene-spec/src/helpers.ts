import type { ProjectDocumentData, SettingsData } from './document';
import type { SceneData, StoryboardSceneData } from './scene';
import { MAX_FRAMES, SPEC_VERSION } from './primitives';

// ---------- waktu ----------
/** Detik → frame (dibulatkan ke terdekat). Menolak nilai tak hingga/NaN; nilai negatif dijepit ke 0. */
export function secToFrames(sec: number, fps: number): number {
  if (!Number.isFinite(sec) || !Number.isFinite(fps) || fps <= 0) throw new RangeError(`secToFrames: sec=${sec}, fps=${fps} tidak valid`);
  return Math.max(0, Math.round(sec * fps));
}

export function framesToSec(frames: number, fps: number): number {
  if (!Number.isFinite(frames) || !Number.isFinite(fps) || fps <= 0) throw new RangeError(`framesToSec: frames=${frames}, fps=${fps} tidak valid`);
  return frames / fps;
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/**
 * Timecode tampilan: `MM:SS.cc` (sentisekon, default) atau `MM:SS:FF` (nomor frame dalam detik itu).
 * Berbasis rasio frame/fps, bukan jam dinding, sehingga selalu deterministik.
 */
export function framesToTimecode(frames: number, fps: number, style: 'centis' | 'frames' = 'centis'): string {
  const f = Math.max(0, Math.round(frames));
  const totalSec = Math.floor(f / fps);
  const mm = Math.floor(totalSec / 60);
  const ss = totalSec % 60;
  if (style === 'frames') return `${pad(mm)}:${pad(ss)}:${pad(f - totalSec * fps)}`;
  const cs = Math.floor(((f - totalSec * fps) * 100) / fps);
  return `${pad(mm)}:${pad(ss)}.${pad(cs)}`;
}

// ---------- timeline ----------
/** Frame awal tiap adegan (kumulatif, tanpa tumpang tindih; transisi diputar di awal adegan masuk). */
export function sceneStartFrames(doc: Pick<ProjectDocumentData, 'scenes'>): number[] {
  const starts: number[] = [];
  let at = 0;
  for (const scene of doc.scenes) {
    starts.push(at);
    at += scene.durationInFrames;
  }
  return starts;
}

export const totalFrames = (doc: Pick<ProjectDocumentData, 'scenes'>): number =>
  doc.scenes.reduce((n, s) => n + s.durationInFrames, 0);

// ---------- pembuatan dokumen ----------
const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Id acak huruf kecil + angka (aman untuk hostname `gerak-asset://`). Memakai rejection sampling agar
 * sebaran seragam (tanpa bias modulo).
 */
export function newId(length = 10): string {
  const limit = 256 - (256 % ID_ALPHABET.length);
  let out = '';
  while (out.length < length) {
    for (const byte of globalThis.crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (byte < limit && out.length < length) out += ID_ALPHABET[byte % ID_ALPHABET.length];
    }
  }
  return out;
}

export const ASPECT_SIZES = {
  '16:9': { width: 1920, height: 1080 },
  '9:16': { width: 1080, height: 1920 },
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
} as const satisfies Record<SettingsData['aspect'], { width: number; height: number }>;

export interface CreateProjectOptions {
  title: string;
  brief?: string;
  language?: string;
  audience?: string;
  aspect: SettingsData['aspect'];
  fps?: SettingsData['fps'];
  themeId: SettingsData['themeId'];
  seed?: number;
  /** Untuk pengujian/deterministik. */
  id?: string;
  now?: Date;
}

/** Proyek kosong yang valid: tanpa storyboard/adegan, takarir aktif, audio kosong. */
export function createEmptyProject(options: CreateProjectOptions): ProjectDocumentData {
  const now = (options.now ?? new Date()).toISOString();
  const seed = options.seed ?? globalThis.crypto.getRandomValues(new Uint32Array(1))[0]! % 2 ** 31;
  return {
    specVersion: SPEC_VERSION,
    id: options.id ?? newId(),
    meta: {
      title: options.title,
      brief: options.brief ?? '',
      language: options.language ?? 'id',
      ...(options.audience !== undefined ? { audience: options.audience } : {}),
      createdAt: now,
      updatedAt: now,
    },
    settings: {
      aspect: options.aspect,
      ...ASPECT_SIZES[options.aspect],
      fps: options.fps ?? 30,
      themeId: options.themeId,
      seed,
    },
    storyboard: [],
    scenes: [],
    audio: { voiceover: [], sfx: [], masterVolume: 1 },
    captions: {
      enabled: true,
      style: { preset: 'clean', position: 'bottom', maxWordsPerLine: 4, font: '$body', color: '#FFFFFF', highlightColor: '$accent' },
    },
    assets: [],
  };
}

export interface FallbackSceneOptions {
  fps: number;
  /** Menimpa durasi (misalnya durasi voiceover). Default: `targetDurationSec` storyboard. */
  durationInFrames?: number;
  sceneId?: string;
}

/**
 * Adegan cadangan bila animasi gagal dibuat setelah REPAIR: latar polos + judul dari teks layar adegan.
 * Selalu valid, bertanda peringatan agar pengguna bisa mencoba lagi (docs/04 Stage 4).
 */
export function fallbackScene(storyboard: StoryboardSceneData, options: FallbackSceneOptions): SceneData {
  const text = (storyboard.onScreenText ?? storyboard.title).slice(0, 200);
  const duration = Math.min(MAX_FRAMES, Math.max(1, options.durationInFrames ?? secToFrames(storyboard.targetDurationSec, options.fps)));
  return {
    id: options.sceneId ?? newId(),
    storyboardId: storyboard.id,
    name: storyboard.title,
    recipe: 'quote-kinetic',
    durationInFrames: duration,
    durationLocked: false,
    background: { kind: 'solid', color: '$bg' },
    ambient: [],
    elements: [
      {
        id: 'title',
        type: 'text',
        name: 'Judul',
        from: 0,
        transform: { x: 0, y: 0, width: 800 },
        text,
        style: { font: '$display', size: text.length > 24 ? 64 : 90, weight: 800, color: '$ink', align: 'center' },
        enter: { preset: 'fade', duration: Math.min(15, duration), easing: 'easeOutCubic' },
      },
    ],
    validation: { warnings: ['Adegan dibuat otomatis (cadangan) karena animasi gagal dibuat. Coba buat ulang adegan ini.'] },
  };
}
