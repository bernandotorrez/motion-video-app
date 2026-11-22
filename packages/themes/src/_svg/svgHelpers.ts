import type { CharacterDef, LibItem, PartMotionHint, PartSpec, PropDef, SceneKitDef, ThemeId } from '../types';

export const ALPHA_ASSET_LICENSE = 'CC0-1.0 (Gerak Studio Original)';
export const ALPHA_ASSET_AUTHOR = 'Gerak Studio Design Team';

export const part = (id: string, inner: string, pivot = '0.5,0.5'): string =>
  `<g id="part-${id}" data-pivot="${pivot}">${inner}</g>`;

export const poseGroup = (pose: string, inner: string): string =>
  `<g id="pose-${pose}">${inner}</g>`;

export const svgDoc = (body: string, width = 200, height = 200): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const pSpec = (id: string, pivot: readonly [number, number], motionHint: PartMotionHint): PartSpec => ({
  id: id.startsWith('part-') ? id : `part-${id}`,
  pivot,
  motionHint,
});

export interface AssetSeed {
  id: string;
  desc: string;
  idTags: readonly string[];
  enTags: readonly string[];
  parts: readonly PartSpec[];
  aspect?: number;
  width?: number;
  height?: number;
  body: string;
}

export function makeProp(themeId: ThemeId, s: AssetSeed): PropDef {
  return {
    id: s.id,
    kind: 'prop',
    themeId,
    tags: { id: [...s.idTags], en: [...s.enTags] },
    description: s.desc,
    parts: s.parts,
    aspect: s.aspect ?? 1,
    svg: svgDoc(s.body, s.width ?? 200, s.height ?? 200),
    license: ALPHA_ASSET_LICENSE,
    author: ALPHA_ASSET_AUTHOR,
  };
}

export function makeKit(themeId: ThemeId, s: AssetSeed & { variants?: readonly string[] }): SceneKitDef {
  return {
    id: s.id,
    kind: 'kit',
    themeId,
    tags: { id: [...s.idTags], en: [...s.enTags] },
    description: s.desc,
    parts: s.parts,
    aspect: s.aspect ?? 1.5,
    variants: s.variants ?? ['default'],
    svg: svgDoc(s.body, s.width ?? 360, s.height ?? 240),
    license: ALPHA_ASSET_LICENSE,
    author: ALPHA_ASSET_AUTHOR,
  };
}

export function makeOrnament(themeId: ThemeId, s: Omit<AssetSeed, 'parts'> & { parts?: readonly PartSpec[] }): LibItem {
  return {
    id: s.id,
    kind: 'ornament',
    themeId,
    tags: { id: [...s.idTags], en: [...s.enTags] },
    description: s.desc,
    parts: s.parts ?? [pSpec('ornament', [0.5, 0.5], 'bob')],
    aspect: s.aspect ?? 1.5,
    svg: svgDoc(s.body, s.width ?? 240, s.height ?? 160),
    license: ALPHA_ASSET_LICENSE,
    author: ALPHA_ASSET_AUTHOR,
  };
}

export function makeChar(themeId: ThemeId, s: AssetSeed & { poses: readonly string[] }): CharacterDef {
  return {
    id: s.id,
    kind: 'character',
    themeId,
    tags: { id: [...s.idTags], en: [...s.enTags] },
    description: s.desc,
    poses: s.poses,
    parts: s.parts,
    aspect: s.aspect ?? 0.85,
    svg: svgDoc(s.body, s.width ?? 200, s.height ?? 240),
    license: ALPHA_ASSET_LICENSE,
    author: ALPHA_ASSET_AUTHOR,
  };
}
