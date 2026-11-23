import type { MotionStyleData } from '@gerak/scene-spec';

export type VibeValues = MotionStyleData['vibe'];

export interface MotionStylePreset {
  id: string;
  name: { id: string; en: string };
  vibe: VibeValues;
}

export const DEFAULT_VIBE: VibeValues = {
  energy: 50,
  mood: 50,
  tempo: 50,
  camera: 50,
  density: 50,
  texture: 50,
};

export const MOTION_STYLE_PRESETS: readonly MotionStylePreset[] = [
  {
    id: 'calm',
    name: { id: 'Tenang & Mengalir', en: 'Calm Documentary' },
    vibe: { energy: 25, mood: 65, tempo: 25, camera: 40, density: 35, texture: 75 },
  },
  {
    id: 'energetic',
    name: { id: 'Energik & Dinamis', en: 'Energetic Pop' },
    vibe: { energy: 85, mood: 80, tempo: 80, camera: 75, density: 75, texture: 30 },
  },
  {
    id: 'snappy',
    name: { id: 'Tegas & Cepat', en: 'Snappy Kinetic' },
    vibe: { energy: 75, mood: 45, tempo: 95, camera: 60, density: 45, texture: 15 },
  },
  {
    id: 'dramatic',
    name: { id: 'Dramatis Sinematik', en: 'Dramatic Cinema' },
    vibe: { energy: 65, mood: 30, tempo: 35, camera: 85, density: 60, texture: 90 },
  },
  {
    id: 'playful',
    name: { id: 'Ceria Memantul', en: 'Playful Bounce' },
    vibe: { energy: 90, mood: 95, tempo: 70, camera: 55, density: 85, texture: 20 },
  },
  {
    id: 'editorial',
    name: { id: 'Editorial Bersih', en: 'Clean Editorial' },
    vibe: { energy: 40, mood: 55, tempo: 55, camera: 30, density: 40, texture: 0 },
  },
];
