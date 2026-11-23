import { deflateSync } from 'node:zlib';
import { createEmptyProject, LLMScene, validateDocument, type LLMSceneData } from '@gerak/scene-spec';
import { z } from 'zod';
import { AIError } from './errors';
import { parseStructuredText } from './http';
import type { DiscoveredOpenAIModel } from './openai-compat';
import type { LLMProvider, ProviderCapabilities } from './types';

export type CompatibilityLevel = 'good' | 'fair' | 'limited';

export interface ProbeOptions {
  planModel: string;
  sceneModel?: string | undefined;
  visionModel?: string | undefined;
  signal?: AbortSignal | undefined;
}

export interface ProbeReport {
  capabilities: ProviderCapabilities;
  compatibility: CompatibilityLevel;
  miniScenePassed: boolean;
  warnings: string[];
  probedAt: string;
}

export const MIN_ANIMATE_CONTEXT_TOKENS = 32_000;

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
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

/** Menghasilkan PNG 64×64 piksel berwarna merah solid dalam base64 untuk uji vision tanpa aset eksternal. */
export function createProbePng64Base64(): string {
  const w = 64;
  const h = 64;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowLen = 1 + w * 3;
  const raw = Buffer.alloc(rowLen * h);
  for (let y = 0; y < h; y++) {
    const off = y * rowLen;
    raw[off] = 0; // filter none
    for (let x = 0; x < w; x++) {
      const px = off + 1 + x * 3;
      raw[px] = 220;
      raw[px + 1] = 32;
      raw[px + 2] = 32;
    }
  }

  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  return png.toString('base64');
}

const TinyProbeSchema = z.object({
  ok: z.boolean(),
});

const VisionProbeSchema = z.object({
  color: z.string(),
});

export function computeCompatibility(
  capabilities: ProviderCapabilities,
  miniScenePassed: boolean,
): CompatibilityLevel {
  if (
    !miniScenePassed ||
    capabilities.structured === 'prompt_only' ||
    (capabilities.contextTokens !== undefined && capabilities.contextTokens < MIN_ANIMATE_CONTEXT_TOKENS)
  ) {
    return 'limited';
  }
  if (capabilities.streaming && capabilities.structured === 'json_schema' && capabilities.vision) {
    return 'good';
  }
  return 'fair';
}

export function degradationWarningsFor(capabilities: ProviderCapabilities): string[] {
  const warnings: string[] = [];
  if (capabilities.structured !== 'json_schema') {
    warnings.push('ai.degradation.structured');
  }
  if (!capabilities.vision) {
    warnings.push('ai.degradation.vision');
  }
  if (!capabilities.streaming) {
    warnings.push('ai.degradation.streaming');
  }
  if (!capabilities.webSearch) {
    warnings.push('ai.degradation.webSearch');
  }
  if (capabilities.contextTokens !== undefined && capabilities.contextTokens < MIN_ANIMATE_CONTEXT_TOKENS) {
    warnings.push('ai.degradation.contextTooSmall');
  }
  return warnings;
}

/** Menolak tahap ANIMATE/ILLUSTRATE bila konteks model diketahui < 32K token (docs/04 §1.4). */
export function assertAnimateContextTokens(capabilities: Pick<ProviderCapabilities, 'contextTokens'> | undefined): void {
  if (capabilities?.contextTokens !== undefined && capabilities.contextTokens < MIN_ANIMATE_CONTEXT_TOKENS) {
    throw new AIError(
      'BAD_REQUEST',
      `Konteks model (${capabilities.contextTokens} token) kurang dari minimum ${MIN_ANIMATE_CONTEXT_TOKENS} token untuk tahap ANIMATE`,
    );
  }
}

/**
 * Menjalankan rangkaian probe kemampuan pada penyedia AI (docs/04 §1.4):
 * (1) `/models` (konteks + harga bila ada), (2) streaming, (3) structured output bertingkat,
 * (4) vision PNG 64×64, dan (5) uji adegan mini + validasi skema.
 */
export async function probeProviderCapabilities(provider: LLMProvider, options: ProbeOptions): Promise<ProbeReport> {
  const sceneModel = options.sceneModel ?? options.planModel;
  const visionModel = options.visionModel ?? sceneModel;
  const signal = options.signal;

  let contextTokens = provider.capabilities.contextTokens;
  let pricing = provider.capabilities.pricing;

  // 1. /models untuk konteks & harga bila endpoint menyediakannya.
  try {
    const models = (await provider.listModels(signal)) as DiscoveredOpenAIModel[];
    const match = models.find((m) => m.id === sceneModel) ?? models.find((m) => m.id === options.planModel);
    if (match?.contextTokens !== undefined) contextTokens = match.contextTokens;
    if (match?.pricing) pricing = match.pricing;
  } catch {
    // `/models` opsional untuk sebagian penyedia kustom; lanjutkan probe inti.
  }

  // 2. Uji streaming dengan prompt super kecil.
  let streaming = false;
  try {
    let textChunks = 0;
    for await (const chunk of provider.stream(
      {
        model: options.planModel,
        maxTokens: 32,
        messages: [{ role: 'user', content: 'Jawab dengan satu kata: OK' }],
      },
      signal,
    )) {
      if (chunk.type === 'text' && chunk.text.length > 0) textChunks++;
    }
    streaming = textChunks > 0;
  } catch {
    streaming = false;
  }

  // 3. Uji output terstruktur (`json_schema` -> `json_object` -> `prompt_only`).
  let structured: ProviderCapabilities['structured'] = 'prompt_only';
  try {
    const res = await provider.structured(
      {
        model: options.planModel,
        maxTokens: 64,
        schema: TinyProbeSchema,
        schemaName: 'ProbeCheck',
        messages: [{ role: 'user', content: 'Kembalikan JSON {"ok": true}' }],
      },
      signal,
    );
    const parsed = TinyProbeSchema.safeParse(res.data ?? parseStructuredText(res.rawText, 'prompt_only'));
    if (parsed.success) {
      structured = provider.capabilities.structured;
    }
  } catch {
    structured = 'prompt_only';
  }

  // 4. Uji vision dengan PNG 64×64 merah solid.
  let vision = false;
  try {
    const imgBase64 = createProbePng64Base64();
    const res = await provider.structured(
      {
        model: visionModel,
        maxTokens: 64,
        schema: VisionProbeSchema,
        schemaName: 'VisionProbe',
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', mediaType: 'image/png', dataBase64: imgBase64 },
              { type: 'text', text: 'Sebutkan warna dominan gambar ini dalam JSON {"color":"..."}' },
            ],
          },
        ],
      },
      signal,
    );
    const parsed = VisionProbeSchema.safeParse(res.data ?? parseStructuredText(res.rawText, 'prompt_only'));
    vision = parsed.success && parsed.data.color.trim().length > 0;
  } catch {
    vision = false;
  }

  // 5. Uji adegan mini + lint skema ProjectDocument.
  let miniScenePassed = false;
  try {
    const res = await provider.structured(
      {
        model: sceneModel,
        maxTokens: 1500,
        schema: LLMScene,
        schemaName: 'MiniSceneProbe',
        messages: [
          {
            role: 'user',
            content: 'Buat satu adegan JSON sederhana berdurasi 90 frame dengan id "s1", background "#0f172a", dan satu elemen teks "Halo".',
          },
        ],
      },
      signal,
    );
    const candidate = LLMScene.safeParse(res.data ?? parseStructuredText(res.rawText, 'prompt_only'));
    if (candidate.success) {
      const sceneData: LLMSceneData = candidate.data;
      const doc = createEmptyProject({ id: 'probe', title: 'Probe', aspect: '16:9', themeId: 'flat-2d' });
      doc.storyboard = [
        { id: 'sb-1', order: 0, title: sceneData.name || 'Probe', narration: 'Halo', targetDurationSec: 3, visualIntent: 'Halo', status: 'ready' },
      ];
      doc.scenes = [{ ...sceneData, id: 's1', storyboardId: 'sb-1' }];
      const val = validateDocument(doc);
      miniScenePassed = val.ok;
    }
  } catch {
    miniScenePassed = false;
  }

  const capabilities: ProviderCapabilities = {
    streaming,
    structured,
    vision,
    // Pencarian web tidak pernah ditebak — hanya aktif bila adapter menyatakannya eksplisit.
    webSearch: provider.capabilities.webSearch,
    promptCaching: provider.capabilities.promptCaching,
    ...(contextTokens !== undefined ? { contextTokens } : {}),
    ...(pricing !== undefined ? { pricing } : {}),
  };

  return {
    capabilities,
    compatibility: computeCompatibility(capabilities, miniScenePassed),
    miniScenePassed,
    warnings: degradationWarningsFor(capabilities),
    probedAt: new Date().toISOString(),
  };
}
