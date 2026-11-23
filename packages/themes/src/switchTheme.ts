import type { ProjectDocumentData, SceneData, SceneElementData } from '@gerak/scene-spec';
import { getTheme } from './registry';
import type { LibItem, ThemeDefinition, ThemeId } from './types';

export interface MappedAssetChange {
  sceneId: string;
  elementId?: string | undefined;
  from: string;
  to: string;
}

export interface UnmappedThemeElement {
  sceneId: string;
  elementId?: string | undefined;
  name: string;
  kind: 'illustration' | 'ornament' | 'character' | 'sceneKit' | 'model3d';
  from: string;
}

export interface ThemeSwitchAnalysis {
  targetThemeId: ThemeId;
  mappedAssets: MappedAssetChange[];
  unmappedElements: UnmappedThemeElement[];
}

function itemsOfKind(theme: ThemeDefinition, kind: UnmappedThemeElement['kind']): readonly LibItem[] {
  switch (kind) {
    case 'illustration':
      return [...theme.library.props, ...theme.library.svg, ...theme.library.kits];
    case 'ornament':
      return [...theme.library.ornaments, ...theme.library.props];
    case 'character':
      return theme.library.characters;
    case 'sceneKit':
      return theme.library.kits;
    case 'model3d':
      return theme.requires3d ? theme.library.props : [];
  }
}

function scoreTagOverlap(sourceItem: LibItem | undefined, candidate: LibItem): number {
  if (!sourceItem) return 0;
  const srcTags = new Set([...sourceItem.tags.id, ...sourceItem.tags.en].map((x) => x.toLowerCase()));
  let score = 0;
  for (const t of [...candidate.tags.id, ...candidate.tags.en]) {
    if (srcTags.has(t.toLowerCase())) score += 2;
  }
  if (sourceItem.id.split('/').pop() === candidate.id.split('/').pop()) score += 3;
  return score;
}

function findItemById(libraryId: string): LibItem | undefined {
  const themePrefix = libraryId.split('/')[0];
  const guesses: string[] = [];
  if (themePrefix === 'cine') guesses.push('cinematic-story');
  else if (themePrefix === 'kawaii') guesses.push('kawaii-explainer');
  else if (themePrefix === 'kids') guesses.push('kids-cartoon');
  else if (themePrefix === 'flat') guesses.push('flat-2d');
  else if (themePrefix === 'kinetic') guesses.push('kinetic-type');
  else if (themePrefix === 'iso') guesses.push('isometric-3d');
  else if (themePrefix === 'lp' || themePrefix === 'lowpoly') guesses.push('lowpoly-3d');
  else if (themePrefix === 'info') guesses.push('infographic');
  else if (themePrefix === 'corp') guesses.push('corporate');
  else if (themePrefix === 'wb') guesses.push('whiteboard');
  else if (themePrefix === 'neon') guesses.push('retro-neon');
  else if (themePrefix === 'paper') guesses.push('paper-history');

  for (const tid of guesses) {
    const t = getTheme(tid);
    if (!t) continue;
    const all = [...t.library.props, ...t.library.kits, ...t.library.ornaments, ...t.library.characters, ...t.library.svg];
    const hit = all.find((x) => x.id === libraryId);
    if (hit) return hit;
  }
  return undefined;
}

function pickBestTargetAsset(
  libraryId: string,
  kind: UnmappedThemeElement['kind'],
  targetTheme: ThemeDefinition,
): LibItem | undefined {
  if (libraryId.startsWith('user/')) return { id: libraryId, kind: 'prop', tags: { id: [], en: [] }, description: '', license: '', author: '' };
  const candidates = itemsOfKind(targetTheme, kind);
  if (candidates.length === 0) return undefined;
  const src = findItemById(libraryId);
  let best = candidates[0]!;
  let bestScore = scoreTagOverlap(src, best);
  for (let i = 1; i < candidates.length; i++) {
    const c = candidates[i]!;
    const s = scoreTagOverlap(src, c);
    if (s > bestScore) {
      bestScore = s;
      best = c;
    }
  }
  return best;
}

/**
 * Menganalisis dampak perpindahan tema seluruh proyek (T-076):
 * mana aset pustaka yang bisa dipetakan langsung dan elemen mana yang tak punya padanan di tema baru.
 */
export function analyzeThemeSwitch(
  doc: Pick<ProjectDocumentData, 'scenes' | 'settings'>,
  targetThemeId: ThemeId,
): ThemeSwitchAnalysis {
  const target = getTheme(targetThemeId);
  const mappedAssets: MappedAssetChange[] = [];
  const unmappedElements: UnmappedThemeElement[] = [];
  if (!target) return { targetThemeId, mappedAssets, unmappedElements };

  for (const scene of doc.scenes) {
    if (scene.sceneKit) {
      const match = pickBestTargetAsset(scene.sceneKit.kitId, 'sceneKit', target);
      if (match) {
        if (match.id !== scene.sceneKit.kitId) {
          mappedAssets.push({ sceneId: scene.id, from: scene.sceneKit.kitId, to: match.id });
        }
      } else {
        unmappedElements.push({
          sceneId: scene.id,
          name: scene.name,
          kind: 'sceneKit',
          from: scene.sceneKit.kitId,
        });
      }
    }

    for (const el of scene.elements) {
      if (el.type === 'illustration' && 'libraryId' in el.source) {
        const match = pickBestTargetAsset(el.source.libraryId, 'illustration', target);
        if (match) {
          mappedAssets.push({ sceneId: scene.id, elementId: el.id, from: el.source.libraryId, to: match.id });
        } else {
          unmappedElements.push({ sceneId: scene.id, elementId: el.id, name: el.name, kind: 'illustration', from: el.source.libraryId });
        }
      } else if (el.type === 'ornament') {
        const matchOrb = pickBestTargetAsset(el.libraryId, 'ornament', target);
        if (matchOrb) {
          mappedAssets.push({ sceneId: scene.id, elementId: el.id, from: el.libraryId, to: matchOrb.id });
        } else {
          unmappedElements.push({ sceneId: scene.id, elementId: el.id, name: el.name, kind: 'ornament', from: el.libraryId });
        }
      } else if (el.type === 'character') {
        const match = pickBestTargetAsset(el.libraryId, 'character', target);
        if (match) {
          mappedAssets.push({ sceneId: scene.id, elementId: el.id, from: el.libraryId, to: match.id });
        } else {
          unmappedElements.push({ sceneId: scene.id, elementId: el.id, name: el.name, kind: 'character', from: el.libraryId });
        }
      } else if (el.type === 'model3d' && el.libraryId && !target.requires3d) {
        unmappedElements.push({ sceneId: scene.id, elementId: el.id, name: el.name, kind: 'model3d', from: el.libraryId });
      }
    }
  }

  return { targetThemeId, mappedAssets, unmappedElements };
}

function remapElement(el: SceneElementData, scene: SceneData, target: ThemeDefinition): SceneElementData | undefined {
  if (el.type === 'text') {
    const treatment =
      el.treatment && el.style.size >= 48
        ? target.textTreatments.headline
        : el.treatment
          ? target.textTreatments.body
          : el.treatment;
    return {
      ...el,
      style: {
        ...el.style,
        font: el.style.size >= 48 ? '$display' : '$body',
      },
      ...(treatment ? { treatment } : {}),
    };
  }
  if (el.type === 'illustration' && 'libraryId' in el.source) {
    const match = pickBestTargetAsset(el.source.libraryId, 'illustration', target);
    if (!match) {
      // Elemen tak terpetakan: tandai butuh regenerasi AI agar tidak rusak.
      return {
        ...el,
        source: { request: `Ilustrasi pengganti "${el.name}" bergaya ${target.name.id}` },
      };
    }
    return { ...el, source: { libraryId: match.id } };
  }
  if (el.type === 'ornament') {
    const match = pickBestTargetAsset(el.libraryId, 'ornament', target);
    if (!match) return undefined;
    return { ...el, libraryId: match.id };
  }
  if (el.type === 'character') {
    const match = pickBestTargetAsset(el.libraryId, 'character', target);
    if (match) return { ...el, libraryId: match.id };
    const propFallback = pickBestTargetAsset(el.libraryId, 'illustration', target);
    if (!propFallback) return undefined;
    return {
      id: el.id,
      type: 'illustration',
      name: el.name,
      from: el.from,
      ...(el.duration !== undefined ? { duration: el.duration } : {}),
      ...(el.depth !== undefined ? { depth: el.depth } : {}),
      transform: el.transform,
      source: { libraryId: propFallback.id },
      ...(el.enter ? { enter: el.enter } : {}),
      ...(el.exit ? { exit: el.exit } : {}),
      ...(el.emphasis ? { emphasis: el.emphasis } : {}),
    };
  }
  if (el.type === 'model3d' && el.libraryId && target.requires3d) {
    const match = pickBestTargetAsset(el.libraryId, 'model3d', target);
    return match ? { ...el, libraryId: match.id } : el;
  }
  if (el.type === 'model3d' && !target.requires3d && !scene.stage3d) {
    return undefined;
  }
  return el;
}

/**
 * Mengganti tema seluruh proyek (T-076) dalam mutasi murni / Immer draft (bisa di-undo 1 langkah):
 * mempertahankan teks, narasi, dan timing adegan, sekaligus memetakan token, font, look, caption preset, dan aset pustaka.
 */
export function switchProjectTheme(draft: ProjectDocumentData, targetThemeId: ThemeId): ThemeSwitchAnalysis {
  const analysis = analyzeThemeSwitch(draft, targetThemeId);
  const target = getTheme(targetThemeId);
  if (!target) return analysis;

  draft.settings.themeId = targetThemeId;
  draft.captions.style.preset = target.captionPreset;

  for (const scene of draft.scenes) {
    if (scene.sceneKit) {
      const kitMatch = pickBestTargetAsset(scene.sceneKit.kitId, 'sceneKit', target);
      if (kitMatch) {
        scene.sceneKit = { kitId: kitMatch.id };
      } else {
        delete scene.sceneKit;
      }
    }
    if (scene.look) {
      scene.look = { ...target.look };
    }
    scene.elements = scene.elements
      .map((el) => remapElement(el, scene, target))
      .filter((el): el is SceneElementData => el !== undefined);
  }

  return analysis;
}
