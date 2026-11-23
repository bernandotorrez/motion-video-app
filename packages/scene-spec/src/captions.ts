import type { ProjectDocumentData } from './document';
import type { SceneData } from './scene';

export interface TimedWordFrame {
  text: string;
  startFrame: number;
  endFrame: number;
}

export interface CaptionCue {
  sceneId: string;
  startFrame: number;
  endFrame: number;
  text: string;
  words: TimedWordFrame[];
}

/**
 * Mengelompokkan daftar kata bertiming frame menjadi cue subtitle yang mudah dibaca,
 * menghormati batas `maxWordsPerLine`, jeda antar-kata (> 12 frame), atau akhir kalimat.
 */
export function segmentWordsIntoCues(
  words: readonly TimedWordFrame[],
  options: { maxWordsPerLine?: number; maxGapFrames?: number; sceneId?: string; offsetFrames?: number } = {},
): CaptionCue[] {
  const maxWords = Math.max(1, options.maxWordsPerLine ?? 6);
  const maxGap = options.maxGapFrames ?? 12;
  const offset = options.offsetFrames ?? 0;
  const sceneId = options.sceneId ?? 'scene';
  if (words.length === 0) return [];

  const cues: CaptionCue[] = [];
  let bucket: TimedWordFrame[] = [];

  const flush = () => {
    if (bucket.length === 0) return;
    const shifted = bucket.map((w) => ({
      text: w.text,
      startFrame: offset + w.startFrame,
      endFrame: offset + w.endFrame,
    }));
    cues.push({
      sceneId,
      startFrame: shifted[0]!.startFrame,
      endFrame: shifted[shifted.length - 1]!.endFrame,
      text: shifted.map((w) => w.text).join(' '),
      words: shifted,
    });
    bucket = [];
  };

  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const prev = bucket[bucket.length - 1];
    const gap = prev ? word.startFrame - prev.endFrame : 0;
    const prevEndsSentence = prev ? /[.!?]$/.test(prev.text) : false;

    if (bucket.length >= maxWords || (bucket.length > 0 && (gap > maxGap || prevEndsSentence))) {
      flush();
    }
    bucket.push(word);
  }
  flush();
  return cues;
}

/** Menghitung offset frame global awal tiap adegan secara berurutan di timeline. */
export function sceneStartOffsets(
  scenes: readonly Pick<SceneData, 'id' | 'storyboardId' | 'durationInFrames'>[],
): Map<string, number> {
  const map = new Map<string, number>();
  let cursor = 0;
  for (const s of scenes) {
    map.set(s.id, cursor);
    map.set(s.storyboardId, cursor);
    cursor += s.durationInFrames;
  }
  return map;
}

/** Membangun daftar cue subtitle global dari trek voiceover + override manual (jika ada). */
export function buildTimelineCaptions(
  audio: ProjectDocumentData['audio'],
  captions: ProjectDocumentData['captions'],
  scenes: readonly Pick<SceneData, 'id' | 'storyboardId' | 'durationInFrames'>[],
): CaptionCue[] {
  if (!captions.enabled) return [];
  const offsets = sceneStartOffsets(scenes);
  const autoCues: CaptionCue[] = [];

  for (const vo of audio.voiceover) {
    const offset = offsets.get(vo.sceneId) ?? 0;
    if (!vo.words || vo.words.length === 0) continue;
    autoCues.push(
      ...segmentWordsIntoCues(vo.words, {
        maxWordsPerLine: captions.style.maxWordsPerLine,
        sceneId: vo.sceneId,
        offsetFrames: offset,
      }),
    );
  }

  const overrides = captions.overrides ?? [];
  if (overrides.length === 0) return autoCues;

  const result = autoCues.filter(
    (cue) => !overrides.some((ov) => ov.startFrame < cue.endFrame && ov.endFrame > cue.startFrame),
  );
  for (const ov of overrides) {
    result.push({
      sceneId: 'override',
      startFrame: ov.startFrame,
      endFrame: ov.endFrame,
      text: ov.text,
      words: [{ text: ov.text, startFrame: ov.startFrame, endFrame: ov.endFrame }],
    });
  }
  return result.sort((a, b) => a.startFrame - b.startFrame);
}
