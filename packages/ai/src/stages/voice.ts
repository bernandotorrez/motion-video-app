import type { ProjectDocumentData, StoryboardSceneData } from '@gerak/scene-spec';
import { proportionalWordTimings, wordsToFrames, type SynthesizeResult, type TtsProvider } from '../tts/types';

export const VOICE_MAX_CONCURRENCY = 3;
export const VOICE_TAIL_PADDING_SEC = 0.4;

export interface VoiceStageInput {
  doc: ProjectDocumentData;
  provider: TtsProvider;
  voiceId: string;
  speed?: number;
  language?: string;
  /** Kosong = seluruh adegan storyboard berurutan yang bernarasi. */
  storyboardIds?: readonly string[];
  /** Jumlah sintesis paralel maksimum (bawaan 3, dibatasi maksimal 3). */
  concurrency?: number;
  /** Simpan audio ke folder proyek dan kembalikan path relatif (`assets/audio/...` atau `audio/vo/...`). */
  saveAudioAsset: (sceneId: string, mime: SynthesizeResult['mime'], data: Buffer) => Promise<string>;
  /** Mengukur durasi asli audio (`ffprobe` di main); kosong = pakai `result.durationSec` / estimasi. */
  measureDurationSec?: (assetPath: string, data: Buffer) => Promise<number | undefined>;
  /** Peta teks narasi lama per sceneId untuk mendeteksi apakah override caption tetap dipertahankan. */
  previousNarrationBySceneId?: ReadonlyMap<string, string>;
  onProgress?: (completed: number, total: number, storyboardId: string) => void;
  signal?: AbortSignal;
}

export interface VoiceStageResult {
  doc: ProjectDocumentData;
  synthesizedCount: number;
  skippedCount: number;
}

/**
 * Stage 2 — VOICE (docs/04 §2 & §5, T-100):
 * Memanggil TTS paralel maks. 3 adegan, mengukur durasi audio nyata, mengatur
 * `durationInFrames = ceil((durasiAudio + 0.4) * fps)` kecuali `durationLocked`,
 * serta mengisi `audio.voiceover` dengan `words` berbasis frame untuk takarir otomatis.
 */
export async function runVoiceStage(input: VoiceStageInput): Promise<VoiceStageResult> {
  const doc: ProjectDocumentData = structuredClone(input.doc);
  const fps = doc.settings.fps;
  const speed = input.speed ?? 1;
  const language = input.language ?? doc.meta.language;
  const concurrency = Math.max(1, Math.min(VOICE_MAX_CONCURRENCY, Math.floor(input.concurrency ?? VOICE_MAX_CONCURRENCY)));

  const ordered = [...doc.storyboard].sort((a, b) => a.order - b.order);
  const filter = input.storyboardIds ? new Set(input.storyboardIds) : undefined;
  const candidates = ordered.filter((sb) => (!filter || filter.has(sb.id)) && sb.narration.trim().length > 0);
  const skippedCount = ordered.filter((sb) => (!filter || filter.has(sb.id)) && sb.narration.trim().length === 0).length;

  if (candidates.length === 0) {
    return { doc, synthesizedCount: 0, skippedCount };
  }

  // Hitung batas awal tiap adegan sebelum perubahan durasi (untuk menjaga caption overrides bila teks narasi sama).
  const oldSceneRanges = new Map<string, { start: number; end: number }>();
  let cursor = 0;
  for (const sc of doc.scenes) {
    oldSceneRanges.set(sc.id, { start: cursor, end: cursor + sc.durationInFrames });
    oldSceneRanges.set(sc.storyboardId, { start: cursor, end: cursor + sc.durationInFrames });
    cursor += sc.durationInFrames;
  }

  let finished = 0;
  let nextIdx = 0;
  const outcomes = new Array<{
    sb: StoryboardSceneData;
    targetSceneId: string;
    assetPath: string;
    durationInFrames: number;
    durationWithPadSec: number;
    words: { text: string; startFrame: number; endFrame: number }[];
  } | undefined>(candidates.length);

  const worker = async () => {
    while (true) {
      input.signal?.throwIfAborted();
      const idx = nextIdx++;
      if (idx >= candidates.length) break;
      const sb = candidates[idx]!;
      const scene = doc.scenes.find((s) => s.storyboardId === sb.id);
      const targetSceneId = scene?.id ?? sb.id;

      const res = await input.provider.synthesize(
        {
          text: sb.narration,
          voiceId: input.voiceId,
          speed,
          language,
        },
        input.signal,
      );

      const assetPath = await input.saveAudioAsset(targetSceneId, res.mime, res.audio);
      const measured = input.measureDurationSec ? await input.measureDurationSec(assetPath, res.audio) : undefined;
      const audioSec = Math.max(0.2, measured ?? res.durationSec ?? sb.targetDurationSec);
      const durationWithPadSec = audioSec + VOICE_TAIL_PADDING_SEC;
      const durationInFrames = Math.max(1, Math.ceil(durationWithPadSec * fps));

      const rawWords = res.words && res.words.length > 0 ? res.words : proportionalWordTimings(sb.narration, audioSec);
      const words = wordsToFrames(rawWords, fps);

      outcomes[idx] = {
        sb,
        targetSceneId,
        assetPath,
        durationInFrames,
        durationWithPadSec,
        words,
      };
      finished += 1;
      input.onProgress?.(finished, candidates.length, sb.id);
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, candidates.length) }, worker));

  const replacedSceneIds = new Set<string>();
  const changedNarrationScenes = new Set<string>();

  for (const item of outcomes) {
    if (!item) continue;
    replacedSceneIds.add(item.targetSceneId);
    replacedSceneIds.add(item.sb.id);

    const prevText = input.previousNarrationBySceneId?.get(item.targetSceneId) ?? input.previousNarrationBySceneId?.get(item.sb.id);
    if (prevText !== undefined && prevText.trim() !== item.sb.narration.trim()) {
      changedNarrationScenes.add(item.targetSceneId);
      changedNarrationScenes.add(item.sb.id);
    }

    const sbRef = doc.storyboard.find((s) => s.id === item.sb.id);
    const sceneRef = doc.scenes.find((s) => s.storyboardId === item.sb.id);
    if (sbRef && !(sceneRef?.durationLocked)) {
      sbRef.targetDurationSec = Math.max(1, Math.min(120, Math.round(item.durationWithPadSec * 10) / 10));
    }
    if (sceneRef && !sceneRef.durationLocked) {
      sceneRef.durationInFrames = item.durationInFrames;
    }

    const existingVoIdx = doc.audio.voiceover.findIndex((v) => v.sceneId === item.targetSceneId || v.sceneId === item.sb.id);
    const entry = {
      sceneId: item.targetSceneId,
      assetPath: item.assetPath,
      durationInFrames: item.durationInFrames,
      voiceId: input.voiceId,
      words: item.words,
    };
    if (existingVoIdx >= 0) {
      doc.audio.voiceover[existingVoIdx] = entry;
    } else {
      doc.audio.voiceover.push(entry);
    }
  }

  // Pertahankan subtitle overrides manual apabila narasi tidak berubah; hapus hanya override untuk adegan yang narasinya berubah.
  if (doc.captions.overrides && doc.captions.overrides.length > 0 && changedNarrationScenes.size > 0) {
    doc.captions.overrides = doc.captions.overrides.filter((ov) => {
      for (const scId of changedNarrationScenes) {
        const range = oldSceneRanges.get(scId);
        if (range && ov.startFrame < range.end && ov.endFrame > range.start) return false;
      }
      return true;
    });
  }

  return {
    doc,
    synthesizedCount: candidates.length,
    skippedCount,
  };
}
