import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import {
  CC0_ATTRIBUTION,
  detectBeatsFromWav,
  ElevenLabsTtsProvider,
  GEMINI_VOICES,
  GeminiTtsProvider,
  MUSIC_LIBRARY,
  proportionalWordTimings,
  SFX_LIBRARY,
  runVoiceStage,
  snapScenesToBeats,
  synthesizeMusicTrackWav,
  synthesizeSfxWav,
  wrapPcmAsWav,
  type TtsProvider,
} from '@gerak/ai';
import { AppError, type ChannelInput, type ChannelOutput, type SettingsData } from '@gerak/ipc-contract';
import { newId, type AssetRefData, type ProjectDocumentData } from '@gerak/scene-spec';
import { probeAudio, type FfmpegPaths } from '../render/ffmpeg';

export interface VoiceServiceDeps {
  settings: () => SettingsData;
  secrets: { get(ref: 'elevenlabs' | 'google'): Promise<string | undefined> };
  projects: {
    open(id: string): Promise<ProjectDocumentData>;
    save(id: string, doc: ProjectDocumentData): Promise<unknown>;
    folderOf(id: string): Promise<string>;
  };
  assets: {
    importBytes(projectId: string, name: string, data: Uint8Array): Promise<{ ok: true; ref: AssetRefData } | { ok: false }>;
  };
  ffmpeg: () => FfmpegPaths | undefined;
  fetch?: typeof fetch | undefined;
}

const SAMPLE_TEXT = {
  id: 'Halo, ini contoh suara narator untuk videomu di Gerak Studio.',
  en: 'Hello, this is a voice narration sample for your video in Gerak Studio.',
} as const;

export function createVoiceService(deps: VoiceServiceDeps) {
  const previewCache = new Map<string, { base64Audio: string; mime: 'audio/mpeg' | 'audio/wav' }>();

  async function providerFor(kind: 'elevenlabs' | 'gemini'): Promise<TtsProvider> {
    if (process.env['AI_REPLAY'] === '1') {
      return {
        id: kind,
        async listVoices() {
          return GEMINI_VOICES.map((v) => ({ ...v }));
        },
        async synthesize(req) {
          const wav = synthesizeSfxWav('pop-bubble') ?? wrapPcmAsWav(Buffer.alloc(24_000));
          const durationSec = Math.max(0.6, (wav.length - 44) / (24_000 * 2));
          return {
            audio: wav,
            mime: 'audio/wav',
            durationSec,
            wordTimings: proportionalWordTimings(req.text, durationSec),
          };
        },
        async testKey() {
          return { ok: true };
        },
      };
    }
    const f = deps.fetch ? { fetch: deps.fetch } : {};
    if (kind === 'elevenlabs') {
      const key = await deps.secrets.get('elevenlabs');
      if (!key) throw new AppError('AUTH_INVALID', 'error.secrets.missing');
      return new ElevenLabsTtsProvider({ apiKey: key, ...f });
    }
    const key = await deps.secrets.get('google');
    if (!key) throw new AppError('AUTH_INVALID', 'error.secrets.missing');
    return new GeminiTtsProvider({ apiKey: key, ...f });
  }

  async function listVoices(req: ChannelInput<'tts:listVoices'>): Promise<ChannelOutput<'tts:listVoices'>> {
    const s = deps.settings();
    const kind = req.provider ?? (s.tts.provider === 'none' ? 'gemini' : s.tts.provider);
    if (kind === 'gemini') {
      return {
        voices: GEMINI_VOICES.map((v) => ({ ...v })),
      };
    }
    const provider = await providerFor('elevenlabs');
    const voices = await provider.listVoices(req.language);
    return { voices };
  }

  async function previewVoice(req: ChannelInput<'tts:previewVoice'>): Promise<ChannelOutput<'tts:previewVoice'>> {
    const speed = req.speed ?? 1;
    const lang = req.language ?? 'id';
    const key = `${req.provider}:${req.voiceId}:${speed}:${lang}`;
    const cached = previewCache.get(key);
    if (cached) return cached;

    const provider = await providerFor(req.provider);
    const text = lang.toLowerCase().startsWith('en') ? SAMPLE_TEXT.en : SAMPLE_TEXT.id;
    const res = await provider.synthesize({ text, voiceId: req.voiceId, speed, language: lang });
    const entry = { base64Audio: res.audio.toString('base64'), mime: res.mime };
    previewCache.set(key, entry);
    return entry;
  }

  async function generateVoice(req: ChannelInput<'tts:generateVoice'>): Promise<ChannelOutput<'tts:generateVoice'>> {
    const s = deps.settings();
    if (s.tts.provider === 'none') {
      throw new AppError('VALIDATION', 'error.tts.disabled');
    }
    const provider = await providerFor(s.tts.provider);
    const doc = await deps.projects.open(req.projectId);
    const projectDir = await deps.projects.folderOf(req.projectId);
    const voiceId = s.tts.voiceId || (s.tts.provider === 'gemini' ? 'Kore' : 'EXAVITQu4vr4xnSDxMaL');
    const tools = deps.ffmpeg();

    const importedAssets: AssetRefData[] = [];
    const prevMap = req.previousNarration ? new Map(Object.entries(req.previousNarration)) : undefined;

    const result = await runVoiceStage({
      doc,
      provider,
      voiceId,
      speed: s.tts.speed,
      language: doc.meta.language,
      ...(req.storyboardIds ? { storyboardIds: req.storyboardIds } : {}),
      ...(prevMap ? { previousNarrationBySceneId: prevMap } : {}),
      saveAudioAsset: async (sceneId, mime, data) => {
        const ext = mime === 'audio/mpeg' ? 'mp3' : 'wav';
        const outcome = await deps.assets.importBytes(req.projectId, `vo-${sceneId}.${ext}`, new Uint8Array(data));
        if (!outcome.ok) throw new AppError('UNKNOWN', 'error.asset.importFailed');
        importedAssets.push(outcome.ref);
        return outcome.ref.path;
      },
      measureDurationSec: async (assetPath) => {
        if (!tools?.ffprobe) return undefined;
        try {
          const info = await probeAudio(tools.ffprobe, join(projectDir, assetPath));
          return info?.durationSec && info.durationSec > 0 ? info.durationSec : undefined;
        } catch {
          return undefined;
        }
      },
    });

    for (const ref of importedAssets) {
      if (!result.doc.assets.some((a) => a.id === ref.id)) {
        result.doc.assets.push(ref);
      }
    }
    await deps.projects.save(req.projectId, result.doc);
    return result;
  }

  function listAudioLibrary(): ChannelOutput<'audio:listLibrary'> {
    return {
      music: MUSIC_LIBRARY.map(({ id, title, mood, bpm, durationSec, license, attribution }) => ({
        id,
        title,
        mood,
        bpm,
        durationSec,
        license,
        attribution,
      })),
      sfx: SFX_LIBRARY.map(({ id, title, category, durationSec, license, attribution }) => ({
        id,
        title,
        category,
        durationSec,
        license,
        attribution,
      })),
      attribution: CC0_ATTRIBUTION,
    };
  }

  function previewBuiltin(req: ChannelInput<'audio:previewBuiltin'>): ChannelOutput<'audio:previewBuiltin'> {
    const wav = req.kind === 'music' ? synthesizeMusicTrackWav(req.id) : synthesizeSfxWav(req.id);
    if (!wav) throw new AppError('NOT_FOUND', 'error.asset.missing');
    return { base64Wav: wav.toString('base64'), mime: 'audio/wav' };
  }

  async function attachMusic(req: ChannelInput<'audio:attachMusic'>): Promise<ChannelOutput<'audio:attachMusic'>> {
    const wav = synthesizeMusicTrackWav(req.trackId);
    if (!wav) throw new AppError('NOT_FOUND', 'error.asset.missing');
    const doc = await deps.projects.open(req.projectId);
    const imported = await deps.assets.importBytes(req.projectId, `music-${req.trackId}.wav`, new Uint8Array(wav));
    if (!imported.ok) throw new AppError('UNKNOWN', 'error.asset.importFailed');
    if (!doc.assets.some((a) => a.id === imported.ref.id)) doc.assets.push(imported.ref);
    doc.audio.music = {
      assetPath: imported.ref.path,
      volume: req.volume ?? 0.25,
      fadeInFrames: Math.round(doc.settings.fps * 0.5),
      fadeOutFrames: Math.round(doc.settings.fps * 0.8),
      ducking: true,
    };
    await deps.projects.save(req.projectId, doc);
    return { doc };
  }

  async function addSfx(req: ChannelInput<'audio:addSfx'>): Promise<ChannelOutput<'audio:addSfx'>> {
    const wav = synthesizeSfxWav(req.sfxId);
    if (!wav) throw new AppError('NOT_FOUND', 'error.asset.missing');
    const doc = await deps.projects.open(req.projectId);
    const imported = await deps.assets.importBytes(req.projectId, `sfx-${req.sfxId}.wav`, new Uint8Array(wav));
    if (!imported.ok) throw new AppError('UNKNOWN', 'error.asset.importFailed');
    if (!doc.assets.some((a) => a.id === imported.ref.id)) doc.assets.push(imported.ref);
    doc.audio.sfx.push({
      id: newId(8),
      assetPath: imported.ref.path,
      atFrame: req.atFrame,
      volume: req.volume ?? 0.8,
    });
    await deps.projects.save(req.projectId, doc);
    return { doc };
  }

  async function detectBeats(req: ChannelInput<'audio:detectBeats'>): Promise<ChannelOutput<'audio:detectBeats'>> {
    const doc = await deps.projects.open(req.projectId);
    const projectDir = await deps.projects.folderOf(req.projectId);
    let wav: Buffer | undefined;
    if (doc.audio.music?.assetPath) {
      wav = await readFile(join(projectDir, doc.audio.music.assetPath)).catch(() => undefined);
    }
    if (!wav && MUSIC_LIBRARY[0]) {
      wav = synthesizeMusicTrackWav(MUSIC_LIBRARY[0].id);
    }
    const map = wav ? detectBeatsFromWav(wav, doc.settings.fps) : { bpm: 120, beats: [0, 15, 30, 45, 60] };
    doc.settings.beatMap = map;
    if (req.snapCuts) snapScenesToBeats(doc, map.beats);
    await deps.projects.save(req.projectId, doc);
    return { bpm: map.bpm, beats: map.beats, doc };
  }

  return {
    listVoices,
    previewVoice,
    generateVoice,
    listAudioLibrary,
    previewBuiltin,
    attachMusic,
    addSfx,
    detectBeats,
  };
}
