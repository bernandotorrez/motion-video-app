import { AppError } from '@gerak/ipc-contract';
import { z } from 'zod';
import { ensureSessionSnapshot } from '../sessionSnapshot';
import type { McpTool } from '../types';
import { fail, isFailure, okJson, openProjectOrFail } from './common';

const CAPTION_PRESETS = ['clean', 'bold-pop', 'karaoke', 'boxed', 'kids'] as const;
const CAPTION_POSITIONS = ['bottom', 'center', 'top'] as const;

const input = z.object({
  projectId: z.string().min(1).describe('Project id.'),
  action: z
    .enum(['list', 'generate_voice', 'attach_music', 'add_sfx', 'captions'])
    .describe(
      '"list" returns available built-in CC0 music/SFX IDs and whether AI voiceover (TTS) is configured; "generate_voice" synthesizes narration for storyboard scenes (drives lipsync & captions); "attach_music" adds CC0 background music with auto-ducking; "add_sfx" places a CC0 sound effect at a frame; "captions" toggles/styles auto-captions.',
    ),
  trackId: z.string().min(1).optional().describe('For attach_music: a music track id from action "list".'),
  sfxId: z.string().min(1).optional().describe('For add_sfx: an SFX id from action "list".'),
  atFrame: z.number().int().min(0).optional().describe('For add_sfx: global 0-based frame index (default 0).'),
  volume: z.number().min(0).max(1).optional().describe('For attach_music (default 0.25) or add_sfx (default 0.8).'),
  storyboardIds: z.array(z.string().min(1)).optional().describe('For generate_voice: optional subset of storyboard scene ids.'),
  captionsEnabled: z.boolean().optional().describe('For captions (or generate_voice): enable or disable auto-captions.'),
  captionPreset: z.enum(CAPTION_PRESETS).optional().describe('For captions: visual caption preset (clean, bold-pop, karaoke, boxed, kids).'),
  captionPosition: z.enum(CAPTION_POSITIONS).optional().describe('For captions: bottom, center, or top.'),
});

export const audioTool: McpTool<typeof input> = {
  name: 'gerak_audio',
  description:
    'Inspect audio capabilities, generate AI voiceover (with automatic lipsync & scene timing when TTS is configured in Gerak Studio), attach built-in CC0 background music with ducking, place CC0 sound effects, or configure auto-captions. Always call action "list" first before promising voiceover.',
  input,
  async run({ projectId, action, trackId, sfxId, atFrame, volume, storyboardIds, captionsEnabled, captionPreset, captionPosition }, { services }) {
    const project = await openProjectOrFail(services, projectId);
    if (isFailure(project)) return project;

    const voice = services.voice;
    if (!voice) return fail('Audio service is not available in this session.');

    if (action === 'list') {
      const lib = voice.listAudioLibrary();
      const tts = services.settings().tts;
      const hasKey = tts.provider !== 'none' && (services.hasTtsKey ? await services.hasTtsKey(tts.provider) : true);
      return okJson({
        ttsConfigured: hasKey,
        ttsProvider: tts.provider,
        ttsVoiceId: tts.voiceId,
        captionsEnabled: project.captions.enabled,
        music: lib.music.map((m) => ({ id: m.id, title: m.title, mood: m.mood, bpm: m.bpm })),
        sfx: lib.sfx.map((s) => ({ id: s.id, title: s.title, category: s.category })),
        note: hasKey
          ? 'AI voiceover is ready. Call gerak_audio with action "generate_voice" after writing scenes with storyboard.narration.'
          : 'AI voiceover is not configured yet (user can add a Gemini or ElevenLabs key in Gerak Studio → Settings → Voice). Built-in CC0 music and SFX work immediately with no API key.',
      });
    }

    if (action === 'generate_voice') {
      await ensureSessionSnapshot(services, projectId);
      try {
        const res = await voice.generateVoice({ projectId, ...(storyboardIds ? { storyboardIds } : {}) });
        if (captionsEnabled !== undefined || captionPreset !== undefined || captionPosition !== undefined) {
          const doc = await services.projects.open(projectId);
          doc.captions = {
            ...doc.captions,
            enabled: captionsEnabled ?? true,
            style: {
              ...doc.captions.style,
              ...(captionPreset ? { preset: captionPreset } : {}),
              ...(captionPosition ? { position: captionPosition } : {}),
            },
          };
          await services.projects.save(projectId, doc);
        }
        return okJson({
          synthesizedCount: res.synthesizedCount,
          skippedCount: res.skippedCount,
          totalDurationFrames: res.doc.scenes.reduce((sum, s) => sum + s.durationInFrames, 0),
          captionsEnabled: captionsEnabled ?? res.doc.captions.enabled,
        });
      } catch (e) {
        if (e instanceof AppError && (e.userMessage === 'error.tts.disabled' || e.userMessage === 'error.secrets.missing')) {
          return fail(
            'AI voiceover is not configured in Gerak Studio yet. Ask the user to enable Gemini or ElevenLabs TTS and add their API key in Gerak Studio → Settings → Voice, or continue with built-in CC0 music & SFX (attach_music / add_sfx).',
          );
        }
        throw e;
      }
    }

    if (action === 'attach_music') {
      if (!trackId) return fail('attach_music requires trackId. Call gerak_audio with action "list" to see valid track IDs.');
      await ensureSessionSnapshot(services, projectId);
      const res = await voice.attachMusic({ projectId, trackId, ...(volume !== undefined ? { volume } : {}) });
      return okJson({ attached: trackId, volume: res.doc.audio.music?.volume ?? volume ?? 0.25, ducking: true });
    }

    if (action === 'add_sfx') {
      if (!sfxId) return fail('add_sfx requires sfxId. Call gerak_audio with action "list" to see valid SFX IDs.');
      await ensureSessionSnapshot(services, projectId);
      const res = await voice.addSfx({ projectId, sfxId, atFrame: atFrame ?? 0, ...(volume !== undefined ? { volume } : {}) });
      return okJson({ added: sfxId, atFrame: atFrame ?? 0, totalSfx: res.doc.audio.sfx.length });
    }

    // action === 'captions'
    await ensureSessionSnapshot(services, projectId);
    const fresh = await services.projects.open(projectId);
    fresh.captions = {
      ...fresh.captions,
      enabled: captionsEnabled ?? fresh.captions.enabled,
      style: {
        ...fresh.captions.style,
        ...(captionPreset ? { preset: captionPreset } : {}),
        ...(captionPosition ? { position: captionPosition } : {}),
      },
    };
    await services.projects.save(projectId, fresh);
    return okJson({ enabled: fresh.captions.enabled, preset: fresh.captions.style.preset, position: fresh.captions.style.position });
  },
};
