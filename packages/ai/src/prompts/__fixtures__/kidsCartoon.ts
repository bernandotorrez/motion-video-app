import type { PromptTheme } from '../types';

/**
 * Tema uji untuk prompt (docs/04 §6 "Ringkasan arah kreatif"). Tema nyata dibuat di T-106; ini hanya fixture
 * agar prompt bisa disnapshot tanpa bergantung pada paket tema.
 */
export const kidsCartoon: PromptTheme = {
  id: 'kids-cartoon',
  name: 'Kids Cartoon',
  directorNotes: 'bright, bouncy, friendly; thick dark outlines; everything squashes and stretches',
  visualVocabulary: ['mascots', 'clouds', 'sun', 'boats', 'animals', 'big round shapes'],
  palette: { bg: '#BDE7FF', surface: '#FFFFFF', ink: '#2B2350', primary: '#FF5E5B', accent: '#FFD23F', accent2: '#3BB273' },
  fonts: { display: 'Baloo 2', body: 'Fredoka' },
  motion: {
    description: 'bouncy, playful, overshoot',
    easings: ['spring-bouncy', 'easeOutBack', 'easeOutElastic'],
    enterFrames: 18,
    exitFrames: 12,
    stagger: 4,
    transitions: ['slide', 'circle-reveal', 'zoom'],
  },
  recipes: [
    { id: 'hero-landscape-title', description: 'big title over a landscape kit' },
    { id: 'character-explain', description: 'mascot explains next to one prop' },
    { id: 'list-cards', description: 'three bouncy cards' },
  ],
  library: [
    { id: 'kids/mascot-bear', description: 'bear mascot with blink and wave parts' },
    { id: 'kids/cloud-puff', description: 'cloud that bobs' },
    { id: 'kids/sun-smile', description: 'sun with spinning rays' },
  ],
  do: ['use thick outlines', 'overshoot every entrance', 'keep sentences short'],
  dont: ['use thin lines', 'use dark or scary imagery', 'use linear easing'],
  fewShotScenes: ['{"name":"Contoh","recipe":"hero-landscape-title","durationInFrames":90}'],
};
