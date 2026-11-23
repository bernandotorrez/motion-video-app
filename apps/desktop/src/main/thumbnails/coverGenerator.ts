import { deflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { contrastRatio, reframeDocumentForAspect, type ProjectDocumentData, type SceneData } from '@gerak/scene-spec';
import { resolveThemeColorFor } from '@gerak/themes';

export interface CoverResult {
  landscapePath: string;
  portraitPath: string;
  sceneId: string;
  frame: number;
}

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, Buffer.from(data), crc]);
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex : '#0F172A';
  return [
    Number.parseInt(clean.slice(1, 3), 16),
    Number.parseInt(clean.slice(3, 5), 16),
    Number.parseInt(clean.slice(5, 7), 16),
  ];
}

/** Membuat PNG terkompresi berukuran tepat `width x height` dengan warna latar + bar aksen tema (fallback/offscreen). */
export function renderCoverFallbackPng(
  width: number,
  height: number,
  bgHex: string,
  accentHex: string,
  inkHex: string,
): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB
  const [br, bg, bb] = hexToRgbTuple(bgHex);
  const [ar, ag, ab] = hexToRgbTuple(accentHex);
  const [ir, ig, ib] = hexToRgbTuple(inkHex);
  const rowLen = 1 + width * 3;
  const raw = Buffer.alloc(rowLen * height);

  const barY0 = Math.round(height * 0.72);
  const barY1 = Math.round(height * 0.84);
  const badgeX0 = Math.round(width * 0.1);
  const badgeX1 = Math.round(width * 0.55);

  for (let y = 0; y < height; y++) {
    const off = y * rowLen;
    raw[off] = 0;
    const inBar = y >= barY0 && y < barY1;
    const inRule = y >= barY0 - 6 && y < barY0;
    for (let x = 0; x < width; x++) {
      const p = off + 1 + x * 3;
      if (inRule) {
        raw[p] = ar;
        raw[p + 1] = ag;
        raw[p + 2] = ab;
      } else if (inBar && x >= badgeX0 && x < badgeX1) {
        raw[p] = ir;
        raw[p + 1] = ig;
        raw[p + 2] = ib;
      } else {
        raw[p] = br;
        raw[p + 1] = bg;
        raw[p + 2] = bb;
      }
    }
  }

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Memilih adegan & frame terbaik berdasarkan kepadatan elemen dan titik tengah adegan (T-166). */
export function pickBestCoverFrame(doc: ProjectDocumentData): { scene: SceneData; frame: number } {
  let bestScene = doc.scenes[0]!;
  let bestScore = -1;
  let globalOffset = 0;
  let bestFrame = 0;

  for (const s of doc.scenes) {
    const hasHero = s.elements.some((e) => e.type === 'illustration' || e.type === 'character' || e.type === 'model3d');
    const score = s.elements.length + (hasHero ? 4 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestScene = s;
      bestFrame = globalOffset + Math.floor(s.durationInFrames * 0.45);
    }
    globalOffset += s.durationInFrames;
  }
  return { scene: bestScene, frame: bestFrame };
}

/** Menghasilkan cover 1280x720 dan 1080x1920 PNG di folder `thumbs/` proyek (`T-166`). */
export async function generateCoversForProject(options: {
  projectDir: string;
  doc: ProjectDocumentData;
  titleOverride?: string | undefined;
  capturePngAt?: ((doc: ProjectDocumentData, frame: number, size: { width: number; height: number }) => Promise<Buffer>) | undefined;
}): Promise<CoverResult> {
  const { projectDir, doc, capturePngAt } = options;
  const thumbsDir = join(projectDir, 'thumbs');
  await mkdir(thumbsDir, { recursive: true });

  const { scene, frame } = pickBestCoverFrame(doc);
  const bgHex =
    (scene.background.kind === 'solid'
      ? resolveThemeColorFor(doc.settings.themeId, scene.background.color)
      : undefined) ??
    resolveThemeColorFor(doc.settings.themeId, '$bg') ??
    '#0F172A';
  const accentHex = resolveThemeColorFor(doc.settings.themeId, '$accent') ?? '#F59E0B';
  let inkHex = resolveThemeColorFor(doc.settings.themeId, '$ink') ?? '#FFFFFF';
  if (contrastRatio(inkHex, bgHex) < 4.5) {
    inkHex = contrastRatio('#FFFFFF', bgHex) >= contrastRatio('#0F172A', bgHex) ? '#FFFFFF' : '#0F172A';
  }

  const landscapePath = join(thumbsDir, 'cover-1280x720.png');
  const portraitPath = join(thumbsDir, 'cover-1080x1920.png');

  let landscapeBuf: Buffer;
  let portraitBuf: Buffer;
  if (capturePngAt) {
    landscapeBuf = await capturePngAt(reframeDocumentForAspect(doc, '16:9'), frame, { width: 1280, height: 720 });
    portraitBuf = await capturePngAt(reframeDocumentForAspect(doc, '9:16'), frame, { width: 1080, height: 1920 });
  } else {
    landscapeBuf = renderCoverFallbackPng(1280, 720, bgHex, accentHex, inkHex);
    portraitBuf = renderCoverFallbackPng(1080, 1920, bgHex, accentHex, inkHex);
  }

  await writeFile(landscapePath, landscapeBuf);
  await writeFile(portraitPath, portraitBuf);

  return { landscapePath, portraitPath, sceneId: scene.id, frame };
}
