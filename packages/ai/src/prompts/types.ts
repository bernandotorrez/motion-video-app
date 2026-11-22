import type { SystemBlock, Message } from '../providers/types';

/** Bagian definisi tema yang dibutuhkan prompt. Paket tema (T-106) menyediakannya dari `ThemeDefinition`. */
export interface PromptTheme {
  id: string;
  name: string;
  directorNotes: string;
  visualVocabulary: readonly string[];
  /** Token → warna, mis. `{ bg: '#0C2A33', accent: '#FF9A52' }`. */
  palette: Readonly<Record<string, string>>;
  fonts: { display: string; body: string };
  motion: {
    description: string;
    easings: readonly string[];
    enterFrames: number;
    exitFrames: number;
    stagger: number;
    transitions: readonly string[];
  };
  recipes: readonly { id: string; description: string }[];
  /** Aset pustaka tema yang boleh dipakai: id + deskripsi singkat. */
  library: readonly { id: string; description: string }[];
  do: readonly string[];
  dont: readonly string[];
  /** Golden scene (JSON) sebagai few-shot. */
  fewShotScenes: readonly string[];
}

export interface PromptCanvas {
  width: number;
  height: number;
  fps: number;
  aspect: '16:9' | '9:16' | '1:1' | '4:5';
}

export interface BuiltPrompt {
  system: SystemBlock[];
  messages: Message[];
}
