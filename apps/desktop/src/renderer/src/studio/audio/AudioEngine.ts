import { sceneStartOffsets, type ProjectDocumentData } from '@gerak/scene-spec';

export interface TrackMixState {
  voMuted: boolean;
  musicMuted: boolean;
  sfxMuted: boolean;
  solo: 'vo' | 'music' | 'sfx' | undefined;
}

export interface AudioEnvelopeEntry {
  sceneId: string;
  startFrame: number;
  durationInFrames: number;
  /** Amplitudo RMS ternormalisasi (0..1) per frame lokal adegan. */
  levels: Float32Array;
}

export interface AudioTimingClip {
  kind: 'vo' | 'music' | 'sfx';
  assetPath: string;
  startSec: number;
  durationSec?: number;
  volume: number;
}

/** Menghitung amplop amplitudo RMS per frame dari AudioBuffer yang sudah didekode (untuk gerak mulut FaceView/CharacterView). */
export function computeFrameEnvelope(samples: Float32Array, sampleRate: number, fps: number, totalFrames: number): Float32Array {
  const out = new Float32Array(Math.max(1, totalFrames));
  const samplesPerFrame = Math.max(1, Math.floor(sampleRate / fps));
  for (let f = 0; f < totalFrames; f++) {
    const start = f * samplesPerFrame;
    if (start >= samples.length) break;
    const end = Math.min(samples.length, start + samplesPerFrame);
    let sq = 0;
    for (let i = start; i < end; i++) {
      const v = samples[i]!;
      sq += v * v;
    }
    const rms = Math.sqrt(sq / Math.max(1, end - start));
    // Skala RMS suara bicara (~0.02..0.25) ke 0..1 agar mulut bergerak jelas tanpa saturasi konstan
    out[f] = Math.min(1, rms * 5.2);
  }
  return out;
}

/** Mengecek apakah ada narasi suara aktif di detik tertentu untuk real-time music ducking. */
export function hasActiveVoiceAt(voRanges: readonly { startSec: number; endSec: number }[], timeSec: number): boolean {
  return voRanges.some((r) => timeSec >= r.startSec && timeSec <= r.endSec);
}

/** Menghitung posisi waktu mulai semua klip audio pada timeline. */
export function buildAudioSchedule(doc: Pick<ProjectDocumentData, 'scenes' | 'audio' | 'settings'>): AudioTimingClip[] {
  const fps = doc.settings.fps;
  const offsets = sceneStartOffsets(doc.scenes);
  const clips: AudioTimingClip[] = [];

  for (const vo of doc.audio.voiceover) {
    const startFrame = offsets.get(vo.sceneId);
    if (startFrame === undefined) continue;
    clips.push({
      kind: 'vo',
      assetPath: vo.assetPath,
      startSec: startFrame / fps,
      durationSec: vo.durationInFrames / fps,
      volume: 1,
    });
  }
  if (doc.audio.music) {
    clips.push({
      kind: 'music',
      assetPath: doc.audio.music.assetPath,
      startSec: 0,
      volume: doc.audio.music.volume,
    });
  }
  for (const sfx of doc.audio.sfx) {
    clips.push({
      kind: 'sfx',
      assetPath: sfx.assetPath,
      startSec: sfx.atFrame / fps,
      volume: sfx.volume,
    });
  }
  return clips;
}

/**
 * Mesin pemutaran audio Web Audio API untuk preview Studio (T-101):
 * menyelaraskan voiceover, musik (dengan ducking real-time), dan SFX terhadap jam `PlayerController`,
 * serta menyediakan `voiceLevel(frame)` bagi animasi bibir `FaceView` & `CharacterView`.
 */
export class AudioPreviewEngine {
  private ctx: AudioContext | undefined;
  private masterGain: GainNode | undefined;
  private voGain: GainNode | undefined;
  private musicGain: GainNode | undefined;
  private sfxGain: GainNode | undefined;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly loading = new Map<string, Promise<AudioBuffer | undefined>>();
  private readonly activeSources: AudioBufferSourceNode[] = [];
  private readonly envelopes = new Map<string, AudioEnvelopeEntry>();
  private doc: Pick<ProjectDocumentData, 'scenes' | 'audio' | 'settings'> | undefined;
  private resolveAssetUrl: (path: string) => string | undefined = () => undefined;
  private mix: TrackMixState = { voMuted: false, musicMuted: false, sfxMuted: false, solo: undefined };
  private playing = false;
  private currentRate = 1;
  private playOriginCtxTime = 0;
  private playOriginTimelineSec = 0;

  setMix(next: Partial<TrackMixState>): void {
    this.mix = { ...this.mix, ...next };
    this.updateGains(this.currentTimeSec());
  }

  getMix(): TrackMixState {
    return this.mix;
  }

  /** Menghitung drift waktu antara jam internal timeline dengan jam Web Audio saat aktif memutar. */
  measureDriftFrames(timelineTimeSec: number, fps: number): number {
    if (!this.playing || !this.ctx) return 0;
    const expectedTimeSec = this.playOriginTimelineSec + (this.ctx.currentTime - this.playOriginCtxTime) * this.currentRate;
    return Math.abs(expectedTimeSec - timelineTimeSec) * fps;
  }

  private currentTimeSec(): number {
    if (!this.playing || !this.ctx) return this.playOriginTimelineSec;
    return this.playOriginTimelineSec + (this.ctx.currentTime - this.playOriginCtxTime) * this.currentRate;
  }

  syncDocument(doc: Pick<ProjectDocumentData, 'scenes' | 'audio' | 'settings'>, assetUrl: (path: string) => string | undefined): void {
    this.doc = doc;
    this.resolveAssetUrl = assetUrl;
    const fps = doc.settings.fps;
    const offsets = sceneStartOffsets(doc.scenes);

    for (const vo of doc.audio.voiceover) {
      const startFrame = offsets.get(vo.sceneId);
      if (startFrame === undefined) continue;
      void this.ensureBuffer(vo.assetPath).then((buf) => {
        if (!buf) return;
        const ch = buf.getChannelData(0);
        const env = computeFrameEnvelope(ch, buf.sampleRate, fps, vo.durationInFrames);
        this.envelopes.set(vo.sceneId, { sceneId: vo.sceneId, startFrame, durationInFrames: vo.durationInFrames, levels: env });
      });
    }
    if (doc.audio.music) void this.ensureBuffer(doc.audio.music.assetPath);
    for (const sfx of doc.audio.sfx) void this.ensureBuffer(sfx.assetPath);
    this.updateGains(this.currentTimeSec());
  }

  /** Tingkat kenyaringan VO (0..1) untuk frame global tertentu — dikirim ke `<Composition voiceLevel={...} />`. */
  voiceLevelAtGlobalFrame = (frame: number): number | undefined => {
    for (const entry of this.envelopes.values()) {
      if (frame >= entry.startFrame && frame < entry.startFrame + entry.durationInFrames) {
        const local = Math.floor(frame - entry.startFrame);
        return entry.levels[local];
      }
    }
    return undefined;
  };

  private ensureContext(): AudioContext | undefined {
    if (typeof window === 'undefined' || typeof window.AudioContext !== 'function') return undefined;
    if (!this.ctx) {
      const ctx = new window.AudioContext();
      this.ctx = ctx;
      this.masterGain = ctx.createGain();
      this.voGain = ctx.createGain();
      this.musicGain = ctx.createGain();
      this.sfxGain = ctx.createGain();
      this.voGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);
    }
    return this.ctx;
  }

  private async ensureBuffer(assetPath: string): Promise<AudioBuffer | undefined> {
    const cached = this.buffers.get(assetPath);
    if (cached) return cached;
    const pending = this.loading.get(assetPath);
    if (pending) return pending;

    const url = this.resolveAssetUrl(assetPath);
    const ctx = this.ensureContext();
    if (!url || !ctx) return undefined;

    const task = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) return undefined;
        const ab = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(ab);
        this.buffers.set(assetPath, decoded);
        return decoded;
      } catch {
        return undefined;
      } finally {
        this.loading.delete(assetPath);
      }
    })();
    this.loading.set(assetPath, task);
    return task;
  }

  private stopSources(): void {
    while (this.activeSources.length > 0) {
      const src = this.activeSources.pop()!;
      try {
        src.stop();
        src.disconnect();
      } catch {
        // sudah berhenti
      }
    }
  }

  private updateGains(timeSec: number): void {
    if (!this.doc || !this.masterGain || !this.voGain || !this.musicGain || !this.sfxGain) return;
    const { solo, voMuted, musicMuted, sfxMuted } = this.mix;
    const voActive = !voMuted && (solo === undefined || solo === 'vo');
    const musicActive = !musicMuted && (solo === undefined || solo === 'music');
    const sfxActive = !sfxMuted && (solo === undefined || solo === 'sfx');

    this.masterGain.gain.value = this.doc.audio.masterVolume;
    this.voGain.gain.value = voActive ? 1 : 0;
    this.sfxGain.gain.value = sfxActive ? 1 : 0;

    const baseMusic = this.doc.audio.music?.volume ?? 0.25;
    const offsets = sceneStartOffsets(this.doc.scenes);
    const fps = this.doc.settings.fps;
    const voRanges = this.doc.audio.voiceover.map((v) => {
      const start = (offsets.get(v.sceneId) ?? 0) / fps;
      return { startSec: start, endSec: start + v.durationInFrames / fps };
    });
    const ducking = Boolean(this.doc.audio.music?.ducking) && hasActiveVoiceAt(voRanges, timeSec);
    this.musicGain.gain.value = musicActive ? (ducking ? baseMusic * 0.28 : baseMusic) : 0;
  }

  onTransport(event: { type: 'play' | 'pause' | 'seek'; timeSeconds: number; rate: number }): void {
    this.currentRate = event.rate;
    this.playOriginTimelineSec = event.timeSeconds;

    if (event.type === 'pause') {
      this.playing = false;
      this.stopSources();
      return;
    }

    if (event.type === 'seek') {
      this.updateGains(event.timeSeconds);
      if (!this.playing) return;
    }

    if (event.type === 'play') {
      this.playing = true;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.doc) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);

    this.stopSources();
    this.playOriginCtxTime = ctx.currentTime;
    const nowCtx = ctx.currentTime;
    const schedule = buildAudioSchedule(this.doc);

    for (const clip of schedule) {
      const buf = this.buffers.get(clip.assetPath);
      if (!buf) continue;
      const targetNode = clip.kind === 'vo' ? this.voGain : clip.kind === 'music' ? this.musicGain : this.sfxGain;
      if (!targetNode) continue;

      if (clip.kind === 'music') {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.playbackRate.value = event.rate;
        src.connect(targetNode);
        const offsetInMusic = buf.duration > 0 ? event.timeSeconds % buf.duration : 0;
        src.start(nowCtx, offsetInMusic);
        this.activeSources.push(src);
        continue;
      }

      const clipEnd = clip.startSec + buf.duration;
      if (clipEnd <= event.timeSeconds) continue;

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = event.rate;
      if (clip.kind === 'sfx') {
        const g = ctx.createGain();
        g.gain.value = clip.volume;
        src.connect(g);
        g.connect(targetNode);
      } else {
        src.connect(targetNode);
      }

      if (event.timeSeconds <= clip.startSec) {
        const delay = (clip.startSec - event.timeSeconds) / event.rate;
        src.start(nowCtx + delay, 0);
      } else {
        const skipOffset = event.timeSeconds - clip.startSec;
        src.start(nowCtx, skipOffset);
      }
      this.activeSources.push(src);
    }

    this.updateGains(event.timeSeconds);
  }

  dispose(): void {
    this.playing = false;
    this.stopSources();
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = undefined;
    }
  }
}
