import { LLMSceneElement, NAMED_EASINGS, PRESET_NAMES, RECIPE_IDS } from '@gerak/scene-spec';
import { describeUnion } from './schemaDoc';

export interface ElementCatalogDoc {
  types: string;
  common: string;
  elements: string;
}

let cachedElements: ElementCatalogDoc | undefined;

/**
 * Katalog elemen DIHASILKAN dari skema `LLMSceneElement`, jadi tidak bisa menyimpang dari yang divalidasi
 * (menambah elemen/kolom di scene-spec otomatis masuk prompt). Deterministik → aman untuk prompt caching.
 */
export function elementCatalog(): ElementCatalogDoc {
  if (cachedElements) return cachedElements;
  const doc = describeUnion(LLMSceneElement, {
    aliasHints: {
      'text.transform': 'Transform',
      'text.shadow': 'ElementShadow',
      'text.enter': 'Animation',
      'text.keyframes': 'Keyframes',
      'text.motionStyle': 'MotionStyle',
      'text.style': 'TextStyle',
      'caption.style': 'CaptionStyle',
      shadow: 'TextShadow',
      x: 'KeyframePoint',
    },
    overrides: { 'group.children': 'Element[]  // any element above except group (one level only)' },
  });
  cachedElements = {
    types: doc.types.join('\n'),
    common: doc.common,
    elements: doc.members.join('\n'),
  };
  return cachedElements;
}

/** `PRESET_NAMES` berurutan: preset masuk/keluar sampai `none`, sisanya penekanan (komentar di scene-spec/animation.ts). */
export function presetGroups(): { enterExit: string[]; emphasis: string[] } {
  const cut = PRESET_NAMES.indexOf('none') + 1;
  return { enterExit: PRESET_NAMES.slice(0, cut), emphasis: PRESET_NAMES.slice(cut) };
}

/** Ringkasan preset + easing + semantik waktu (docs/03 §8) yang perlu diketahui model. */
export function presetCatalogDoc(): string {
  const { enterExit, emphasis } = presetGroups();
  return [
    `Enter/exit presets: ${enterExit.join(', ')}.`,
    `Emphasis presets (loop on a visible element): ${emphasis.join(', ')}.`,
    `Easings: ${NAMED_EASINGS.join(', ')}, or cubic-bezier(x1,y1,x2,y2) with x1 and x2 in 0..1.`,
    'Params: direction (left|right|up|down), distance, amount, angle, scaleFrom, frequency (Hz; above 3 Hz is flagged as unsafe flashing).',
    '- params.direction is the side an element enters FROM and the side it exits TO.',
    '- Default easings: enter easeOutCubic, exit easeInCubic, emphasis easeInOutCubic. Prefer easeOutExpo/easeOutBack for hero entrances.',
    '- Emphasis starts after enter finishes; exit ends at the end of the element (or scene). exit.at (frames relative to from) overrides the exit start.',
    '- keyframes use frames RELATIVE TO THE SCENE START and ABSOLUTE values (not deltas); after a keyframe its value overrides presets.',
    '- `==word==` inside text marks the emphasized keyword; `**word**` is bold.',
  ].join('\n');
}

export const RECIPE_LIST = RECIPE_IDS.join(', ');
