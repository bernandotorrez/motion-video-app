import { RECIPES, DEFAULT_RECIPE_THEME } from '@gerak/themes';
import type { PromptTheme } from './types';

/**
 * Tema prompt SEMENTARA untuk semua `themeId` sampai paket tema nyata ada (T-106): palet dan recipe dari paket tema,
 * arahan kreatif generik. Hasilnya valid tetapi belum membawa karakter tema (kosakata visual, few-shot, pustaka);
 * jangan dipakai sebagai alasan menunda T-106.
 */
export function interimPromptTheme(themeId: string): PromptTheme {
  const { colors, motion } = DEFAULT_RECIPE_THEME;
  return {
    id: themeId,
    name: themeId,
    directorNotes: 'clear, confident motion graphics; one strong hero visual per scene; restrained, readable typography',
    visualVocabulary: ['illustrated props', 'layered backdrop', 'soft ambient particles', 'camera drift'],
    palette: { ...colors },
    fonts: { display: 'Baloo 2', body: 'Plus Jakarta Sans' },
    motion: {
      description: 'smooth, decisive, slightly overshooting',
      easings: [motion.easing, 'easeOutCubic', 'easeOutBack'],
      enterFrames: motion.enterFrames,
      exitFrames: 12,
      stagger: motion.stagger,
      transitions: ['fade', 'slide', 'zoom'],
    },
    recipes: Object.values(RECIPES).map((r) => ({ id: r.id, description: r.title })),
    library: [],
    do: ['give every scene a clear hero visual', 'stagger entrances', 'keep on-screen text short'],
    dont: ['animate everything at once', 'use linear easing', 'put text outside the safe area'],
    fewShotScenes: [],
  };
}
