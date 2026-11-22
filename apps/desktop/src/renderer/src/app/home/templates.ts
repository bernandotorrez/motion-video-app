import type { AspectOption, ThemeOption } from './homeOptions';

export interface Template {
  id: 'science' | 'promo' | 'history' | 'tips' | 'numbers';
  themeId: ThemeOption;
  aspect: AspectOption;
  durationSec: number;
}

/** Judul dan brief ada di i18n (`home.templates.<id>`). Thumbnail menyusul bersama tema nyata (T-106/T-154). */
export const TEMPLATES: readonly Template[] = [
  { id: 'science', themeId: 'kids-cartoon', aspect: '9:16', durationSec: 30 },
  { id: 'promo', themeId: 'corporate', aspect: '9:16', durationSec: 15 },
  { id: 'history', themeId: 'cinematic-story', aspect: '16:9', durationSec: 60 },
  { id: 'tips', themeId: 'kinetic-type', aspect: '9:16', durationSec: 30 },
  { id: 'numbers', themeId: 'infographic', aspect: '16:9', durationSec: 30 },
];
