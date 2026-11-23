import { z } from 'zod';
import {
  newId,
  validateDocument,
  type ProjectDocumentData,
  type SceneData,
  type ValidationContext,
} from '@gerak/scene-spec';
import { autoFixDocument } from '../lint/autofix';
import { createLibraryIndex, type LibraryIndex } from '../library/search';
import { defaultModelsFor, type QualityMode } from '../models';
import type { PromptTheme } from '../prompts/types';
import type { LLMProvider, Usage } from '../providers/types';
import { addUsage } from './animate';
import { generateScenes } from './repair';

export type PromptFormatPreset = 'none' | 'myth-vs-fact' | 'top-n' | 'story-hook';

export const PromptAssistOutput = z.strictObject({
  improvedBrief: z.string().min(10).max(4000),
  suggestedTitle: z.string().min(3).max(80),
  rationales: z.array(z.string().min(3).max(240)).min(1).max(4),
});
export type PromptAssistOutputData = z.infer<typeof PromptAssistOutput>;

export const HookSuggestOutput = z.strictObject({
  score: z.number().int().min(0).max(100),
  feedback: z.string().min(5).max(400),
  alternatives: z.array(z.string().min(5).max(260)).length(3),
});
export type HookSuggestOutputData = z.infer<typeof HookSuggestOutput>;

export interface SceneVariationItem {
  id: string;
  label: string;
  styleNote: string;
  scene: SceneData;
}

const FORMAT_GUIDE: Record<PromptFormatPreset, string> = {
  none: 'Strukturkan naskah ringkas dengan pembuka kuat, isi terurut, dan penutup jelas.',
  'myth-vs-fact': 'Gunakan struktur "Mitos vs Fakta": buka dengan miskonsepsi umum lalu koreksi berbasis bukti.',
  'top-n': 'Gunakan struktur daftar bernomor ("Top 3/5") dengan ritme cepat dan poin kontras per segmen.',
  'story-hook': 'Gunakan alur "Story-Hook": mulai di tengah konflik/pertanyaan tajam dalam 3 detik pertama, lalu uraikan.',
};

/**
 * Memperbaiki brief pengguna dan menyarankan judul menarik menggunakan model ringan (`light`, T-080/T-169).
 */
export async function improvePromptAndTitle(
  provider: LLMProvider,
  input: {
    brief: string;
    language: string;
    audience?: string | undefined;
    formatPreset?: PromptFormatPreset | undefined;
    mode?: QualityMode | undefined;
    model?: string | undefined;
  },
  signal?: AbortSignal,
): Promise<{ result: PromptAssistOutputData; usage: Usage }> {
  const model = input.model ?? defaultModelsFor(provider.id, input.mode ?? 'balanced').light;
  const preset = input.formatPreset ?? 'none';
  const langLabel = input.language.startsWith('en') ? 'English' : 'Indonesian (Bahasa Indonesia)';

  const res = await provider.structured(
    {
      model,
      system: [
        {
          text: `Anda editor video gerak profesional. Tugas: tingkatkan kejelasan brief pengguna, tambahkan hook pembuka 3 detik pertama, dan buat judul video ringkas. Bahasa keluaran: ${langLabel}. ${FORMAT_GUIDE[preset]}`,
        },
      ],
      messages: [
        {
          role: 'user',
          content: `Brief awal:\n${input.brief}\n${input.audience ? `Audiens: ${input.audience}\n` : ''}Kembalikan JSON sesuai skema.`,
        },
      ],
      maxTokens: 1200,
      effort: 'low',
      schema: PromptAssistOutput,
      schemaName: 'PromptAssistOutput',
    },
    signal,
  );

  const parsed = PromptAssistOutput.parse(res.data);
  return { result: parsed, usage: res.usage };
}

/**
 * Menilai kekuatan hook adegan pertama (0-100) serta menghasilkan 3 alternatif hook pembuka (`light`, T-169).
 */
export async function suggestHooks(
  provider: LLMProvider,
  input: {
    narration: string;
    topic: string;
    language: string;
    mode?: QualityMode | undefined;
    model?: string | undefined;
  },
  signal?: AbortSignal,
): Promise<{ result: HookSuggestOutputData; usage: Usage }> {
  const model = input.model ?? defaultModelsFor(provider.id, input.mode ?? 'balanced').light;
  const langLabel = input.language.startsWith('en') ? 'English' : 'Indonesian (Bahasa Indonesia)';

  const res = await provider.structured(
    {
      model,
      system: [
        {
          text: `Anda penulis skrip video pendek (3 detik pertama). Beri skor 0-100 pada kalimat pembuka, jelaskan alasan singkatnya, lalu tulis 3 alternatif hook baru yang tajam dan relevan. Bahasa: ${langLabel}.`,
        },
      ],
      messages: [
        {
          role: 'user',
          content: `Topik: ${input.topic}\nNarasi pembuka saat ini:\n${input.narration || '(kosong)'}`,
        },
      ],
      maxTokens: 1000,
      effort: 'low',
      schema: HookSuggestOutput,
      schemaName: 'HookSuggestOutput',
    },
    signal,
  );

  const parsed = HookSuggestOutput.parse(res.data);
  return { result: parsed, usage: res.usage };
}

const VARIATION_DIRECTIONS = [
  { id: 'var-spotlight', label: 'Fokus Tipografi', styleNote: 'Teks besar kontras tinggi di tengah sebagai jangkar utama.' },
  { id: 'var-split', label: 'Kartu Terbagi', styleNote: 'Komposisi dua zona seimbang antara visual utama dan poin ringkas.' },
  { id: 'var-rhythm', label: 'Urutan Dinamis', styleNote: 'Masuk bertahap dengan aksen bentuk geometris penuntun mata.' },
] as const;

/**
 * Menghasilkan 3 variasi animasi & tata letak tervalidasi untuk SATU adegan agar pengguna memilih versi terbaik (T-079).
 */
export async function generateSceneVariations(
  provider: LLMProvider,
  input: {
    project: ProjectDocumentData;
    storyboardId: string;
    theme: PromptTheme;
    library?: LibraryIndex | undefined;
    validation?: ValidationContext | undefined;
    mode?: QualityMode | undefined;
    model?: string | undefined;
    makeId?: (() => string) | undefined;
  },
  signal?: AbortSignal,
): Promise<{ variations: SceneVariationItem[]; usage: Usage }> {
  const sb = input.project.storyboard.find((s) => s.id === input.storyboardId);
  if (!sb) {
    throw new Error(`Adegan storyboard ${input.storyboardId} tidak ditemukan`);
  }
  const makeId = input.makeId ?? (() => newId());
  const lib = input.library ?? createLibraryIndex([]);
  const existingScene = input.project.scenes.find((s) => s.storyboardId === input.storyboardId);
  let totalUsage: Usage = { input: 0, output: 0 };
  const variations: SceneVariationItem[] = [];

  for (const dir of VARIATION_DIRECTIONS) {
    const clonedProject: ProjectDocumentData = {
      ...input.project,
      storyboard: input.project.storyboard.map((s) =>
        s.id === input.storyboardId
          ? {
              ...s,
              visualIntent: `${s.visualIntent}. Variasi tata letak: ${dir.styleNote}`,
            }
          : s,
      ),
    };

    const generated = await generateScenes(
      provider,
      {
        project: clonedProject,
        theme: input.theme,
        scenes: [
          {
            storyboardId: input.storyboardId,
            ...(existingScene ? { durationInFrames: existingScene.durationInFrames } : {}),
          },
        ],
        ...(input.mode !== undefined ? { mode: input.mode } : {}),
        ...(input.model !== undefined ? { model: input.model } : {}),
        concurrency: 1,
        library: lib,
        ...(input.validation !== undefined ? { validation: input.validation } : {}),
        makeId,
      },
      { signal },
    );

    totalUsage = addUsage(totalUsage, generated.usage);

    const outcome = generated.results[0];
    if (outcome && outcome.status === 'ready') {
      const fixedDoc = autoFixDocument(
        { ...input.project, scenes: [outcome.scene] },
        input.validation ?? {},
      ).doc;
      const candidate = fixedDoc.scenes[0]!;
      validateDocument({ ...input.project, scenes: [candidate] }, input.validation ?? {});
      variations.push({
        id: dir.id,
        label: dir.label,
        styleNote: dir.styleNote,
        scene: {
          ...candidate,
          id: existingScene?.id ?? candidate.id,
        },
      });
    }
  }

  return { variations, usage: totalUsage };
}
