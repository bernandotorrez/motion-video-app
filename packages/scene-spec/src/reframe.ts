import {
  ASPECT_SIZES,
  canvasUnits,
  estimateTextBox,
  safeRect,
  type ProjectDocumentData,
  type SceneElementData,
} from './index';

export type VideoAspect = ProjectDocumentData['settings']['aspect'];

function clampTextToSafe(
  el: Extract<SceneElementData, { type: 'text' }>,
  safe: ReturnType<typeof safeRect>,
  sx: number,
  sy: number,
): Extract<SceneElementData, { type: 'text' }> {
  const safeW = safe.right - safe.left;
  const scaledSize = Math.max(18, Math.round(el.style.size * Math.min(sx, sy) * 0.95));
  const scaledW =
    el.transform.width !== undefined ? Math.min(safeW, Math.max(120, Math.round(el.transform.width * sx))) : undefined;
  const scaledMaxW =
    el.maxWidth !== undefined ? Math.min(safeW, Math.max(120, Math.round(el.maxWidth * sx))) : undefined;

  let x = Math.round(el.transform.x * sx);
  let y = Math.round(el.transform.y * sy);
  const box = estimateTextBox({
    text: el.text,
    size: scaledSize,
    lineHeight: el.style.lineHeight,
    width: scaledW ?? Math.min(safeW, Math.round(safeW * 0.9)),
    maxWidth: scaledMaxW,
    scale: el.transform.scale,
    anchor: el.transform.anchor,
    x,
    y,
  });

  if (box.left < safe.left) x += Math.ceil(safe.left - box.left);
  else if (box.right > safe.right) x -= Math.ceil(box.right - safe.right);

  if (box.top < safe.top) y += Math.ceil(safe.top - box.top);
  else if (box.bottom > safe.bottom) y -= Math.ceil(box.bottom - safe.bottom);

  return {
    ...el,
    style: { ...el.style, size: scaledSize },
    transform: {
      ...el.transform,
      x,
      y,
      ...(scaledW !== undefined ? { width: scaledW } : {}),
    },
    ...(scaledMaxW !== undefined ? { maxWidth: scaledMaxW } : {}),
  };
}

function scaleElement(el: SceneElementData, sx: number, sy: number, safe: ReturnType<typeof safeRect>, nested = false): SceneElementData {
  if (el.type === 'text' && !nested) {
    return clampTextToSafe(el, safe, sx, sy);
  }
  const factor = Math.min(sx, sy);
  const nextTransform = {
    ...el.transform,
    x: Math.round(el.transform.x * sx),
    y: Math.round(el.transform.y * sy),
    ...(el.transform.width !== undefined ? { width: Math.max(8, Math.round(el.transform.width * sx)) } : {}),
    ...(el.transform.height !== undefined ? { height: Math.max(8, Math.round(el.transform.height * sy)) } : {}),
  };

  if (el.type === 'group') {
    return {
      ...el,
      transform: nextTransform,
      children: el.children.map((c) => scaleElement(c, factor, factor, safe, true)),
    };
  }
  return { ...el, transform: nextTransform };
}

/**
 * Mengadaptasi tata letak `ProjectDocument` ke rasio aspek target (`9:16`, `16:9`, `1:1`, `4:5`, T-165),
 * mempertahankan sistem koordinat terpusat (`canvasUnits`) serta memastikan seluruh teks berada di dalam `safeRect`.
 */
export function reframeDocumentForAspect(doc: ProjectDocumentData, targetAspect: VideoAspect): ProjectDocumentData {
  if (doc.settings.aspect === targetAspect) return doc;
  const srcUnits = canvasUnits(doc.settings);
  const { width, height } = ASPECT_SIZES[targetAspect];
  const dstUnits = canvasUnits({ width, height });
  const sx = dstUnits.w / srcUnits.w;
  const sy = dstUnits.h / srcUnits.h;
  const safe = safeRect({ width, height });

  return {
    ...doc,
    settings: {
      ...doc.settings,
      aspect: targetAspect,
      width,
      height,
    },
    scenes: doc.scenes.map((scene) => ({
      ...scene,
      elements: scene.elements.map((el) => scaleElement(el, sx, sy, safe)),
    })),
  };
}
