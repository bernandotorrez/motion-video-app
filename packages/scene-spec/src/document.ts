import { z } from 'zod';
import { AssetPath, Frame, Id, Iso, SPEC_VERSION } from './primitives';
import { CaptionStyle } from './elements';
import { Scene, StoryboardScene } from './scene';
import { MotionStyle } from './style';

export const ASPECTS = ['16:9', '9:16', '1:1', '4:5'] as const;
export const Aspect = z.enum(ASPECTS);
export const Fps = z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(60)]);

export const THEME_IDS = [
  'flat-2d', 'kinetic-type', 'kids-cartoon', 'isometric-3d', 'lowpoly-3d', 'infographic', 'corporate',
  'whiteboard', 'retro-neon', 'paper-history', 'cinematic-story', 'kawaii-explainer',
] as const;
export const ThemeId = z.enum(THEME_IDS);

export const Meta = z.strictObject({
  title: z.string().min(1).max(120),
  /** Brief asli pengguna. */
  brief: z.string().max(5000),
  /** Kode bahasa BCP-47, mis. `id`, `en`, `jv`. */
  language: z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, 'Kode bahasa BCP-47, mis. id atau en-US'),
  audience: z.string().max(120).optional(),
  createdAt: Iso,
  updatedAt: Iso,
});

export const Settings = z.strictObject({
  aspect: Aspect,
  width: z.number().int().min(64).max(8192),
  height: z.number().int().min(64).max(8192),
  fps: Fps,
  themeId: ThemeId,
  themeOverrides: z.record(z.string().max(40), z.string().max(200)).optional(),
  brandKitId: Id.optional(),
  /** Benih untuk noise/partikel deterministik. */
  seed: z.number().int().min(0).max(2 ** 31 - 1),
  motionStyle: MotionStyle.optional(),
  beatMap: z.strictObject({ bpm: z.number().min(30).max(300), beats: z.array(Frame).max(5000) }).optional(),
  formats: z.array(Aspect).max(4).optional(),
  languageVariants: z
    .array(
      z.strictObject({
        lang: z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/),
        narration: z.record(Id, z.string().max(3000)),
        onScreen: z.record(Id, z.string().max(300)),
      }),
    )
    .max(8)
    .optional(),
});

const Words = z.array(z.strictObject({ text: z.string().max(80), startFrame: Frame, endFrame: Frame })).max(2000);

export const AudioTrackSet = z.strictObject({
  voiceover: z
    .array(
      z.strictObject({
        sceneId: Id,
        assetPath: AssetPath,
        durationInFrames: z.number().int().min(1).max(36000),
        voiceId: z.string().min(1).max(120),
        words: Words.optional(),
      }),
    )
    .max(200),
  music: z
    .strictObject({
      assetPath: AssetPath,
      volume: z.number().min(0).max(1),
      fadeInFrames: Frame,
      fadeOutFrames: Frame,
      ducking: z.boolean(),
    })
    .optional(),
  sfx: z
    .array(z.strictObject({ id: Id, assetPath: AssetPath, atFrame: Frame, volume: z.number().min(0).max(1) }))
    .max(500),
  masterVolume: z.number().min(0).max(1),
});

export const CaptionTrack = z.strictObject({
  enabled: z.boolean(),
  style: CaptionStyle,
  /** Segmen otomatis diturunkan dari `voiceover.words`; edit manual disimpan sebagai override. */
  overrides: z.array(z.strictObject({ startFrame: Frame, endFrame: Frame, text: z.string().max(300) })).max(2000).optional(),
});

export const ASSET_KINDS = ['image', 'svg', 'lottie', 'audio', 'font', 'model'] as const;
export const AssetRef = z.strictObject({
  id: Id,
  kind: z.enum(ASSET_KINDS),
  /** Path relatif terhadap folder proyek. */
  path: AssetPath,
  sha256: z.string().regex(/^[0-9a-f]{64}$/, 'sha256 harus 64 karakter hex huruf kecil'),
  bytes: z.number().int().min(0),
  name: z.string().max(200).optional(),
  license: z.string().max(200).optional(),
});

export const ProjectDocument = z.strictObject({
  specVersion: z.literal(SPEC_VERSION),
  id: Id,
  meta: Meta,
  settings: Settings,
  storyboard: z.array(StoryboardScene).max(200),
  scenes: z.array(Scene).max(200),
  audio: AudioTrackSet,
  captions: CaptionTrack,
  assets: z.array(AssetRef).max(2000),
});

export type ProjectDocumentData = z.infer<typeof ProjectDocument>;
export type SettingsData = z.infer<typeof Settings>;
export type AssetRefData = z.infer<typeof AssetRef>;
