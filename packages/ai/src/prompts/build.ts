// Konsumen paket (desktop) mengompilasi sumber ini langsung; deklarasi `*.md?raw` harus ikut terbawa.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../markdown.d.ts" />
import { canvasUnits, formatIssuesForLLM, safeRect, type Issue } from '@gerak/scene-spec';
import editSystem from './edit.system.md?raw';
import editUser from './edit.user.md?raw';
import criticSystem from './critic.system.md?raw';
import criticUser from './critic.user.md?raw';
import illustrateSystem from './illustrate.system.md?raw';
import illustrateUser from './illustrate.user.md?raw';
import planSystem from './plan.system.md?raw';
import regenSystem from './regen.system.md?raw';
import regenUser from './regen.user.md?raw';
import planUser from './plan.user.md?raw';
import repairSystem from './repair.system.md?raw';
import repairUser from './repair.user.md?raw';
import codeSystem from './code.system.md?raw';
import sceneSystem from './scene.system.md?raw';
import sceneUser from './scene.user.md?raw';
import segmentSystem from './segment.system.md?raw';
import segmentUser from './segment.user.md?raw';
import { elementCatalog, presetCatalogDoc, RECIPE_LIST } from './catalog';
import { fence, PromptError, renderTemplate, type PromptVars } from './template';
import type { ContentPart } from '../providers/types';
import type { BuiltPrompt, PromptCanvas, PromptTheme } from './types';

const LANGUAGE_NAMES: Record<string, string> = { id: 'Indonesian', en: 'English' };
export const languageName = (code: string): string => LANGUAGE_NAMES[code.toLowerCase().split('-')[0]!] ?? code;

/** docs/04 §1: Indonesia 2,4–2,8 kata/dtk, Inggris 2,3–2,6; audiens anak lebih pelan. */
export function wordsPerSecond(language: string, audience: string): number {
  const base = language.toLowerCase().startsWith('en') ? 2.45 : 2.6;
  return /kid|child|anak/i.test(audience) ? Math.round((base - 0.3) * 100) / 100 : base;
}

/** docs/04 §2: jumlah adegan = round(durasi/5) ± 2 (minimum 3). */
export function sceneCountRange(durationSec: number): { min: number; max: number } {
  const target = Math.max(1, Math.round(durationSec / 5));
  return { min: Math.max(3, target - 2), max: Math.max(4, target + 2) };
}

const round = (n: number) => Math.round(n);
const list = (items: readonly string[]) => (items.length > 0 ? items.join('; ') : '(none)');

function themeVars(theme: PromptTheme): PromptVars {
  return {
    name: theme.name,
    directorNotes: theme.directorNotes,
    visualVocabulary: [...theme.visualVocabulary],
    paletteDoc: Object.entries(theme.palette)
      .map(([k, v]) => `$${k}=${v}`)
      .join(', '),
    fontDisplay: theme.fonts.display,
    fontBody: theme.fonts.body,
    motionDescription: theme.motion.description,
    motionEasings: [...theme.motion.easings],
    enterFrames: theme.motion.enterFrames,
    stagger: theme.motion.stagger,
    transitions: [...theme.motion.transitions],
    libraryDoc: list(theme.library.map((l) => `${l.id} (${l.description})`)),
    recipesDoc: theme.recipes.length > 0 ? theme.recipes.map((r) => `${r.id}: ${r.description}`).join(' | ') : RECIPE_LIST,
    do: list(theme.do),
    dont: list(theme.dont),
    fewShotScenes:
      theme.fewShotScenes.length > 0 ? theme.fewShotScenes.map((s, i) => `Example ${i + 1}:\n${s}`).join('\n\n') : '(none)',
  };
}

/** Katalog elemen; varian `code` (Pro) hanya disebut bila diizinkan, supaya model tidak mencoba memakainya. */
function catalogVars(allowCode = false): PromptVars {
  const c = elementCatalog();
  const elements = allowCode ? c.elements : c.elements.split('\n').filter((line) => !line.startsWith('code:')).join('\n');
  return { elementTypesDoc: c.types, elementCommonDoc: c.common, elementCatalogDoc: elements, presetCatalogDoc: presetCatalogDoc() };
}

// ---------- PLAN ----------
export interface PlanPromptInput {
  brief: string;
  durationSec: number;
  canvas: PromptCanvas;
  audience: string;
  /** Kode bahasa konten, mis. `id`. */
  language: string;
  theme: PromptTheme;
}

export function buildPlanPrompt(input: PlanPromptInput): BuiltPrompt {
  const { min, max } = sceneCountRange(input.durationSec);
  const system = renderTemplate(planSystem, {
    durationSec: input.durationSec,
    aspect: input.canvas.aspect,
    audience: input.audience,
    languageName: languageName(input.language),
    theme: themeVars(input.theme),
    minScenes: min,
    maxScenes: max,
    wordsPerSec: wordsPerSecond(input.language, input.audience),
  });
  const user = renderTemplate(planUser, {
    durationSec: input.durationSec,
    aspect: input.canvas.aspect,
    brief: fence('brief', input.brief),
  });
  return { system: [{ text: system, cacheable: true }], messages: [{ role: 'user', content: user }] };
}

// ---------- REGENERATE (satu adegan storyboard) ----------
export interface RegenScene {
  title: string;
  narration: string;
  onScreenText?: string | undefined;
  visualIntent: string;
  layoutHint?: string | undefined;
  targetDurationSec: number;
}

export interface RegenPromptInput {
  brief: string;
  canvas: PromptCanvas;
  audience: string;
  language: string;
  theme: PromptTheme;
  /** Seluruh storyboard berurutan; `index` (0-based) = adegan yang ditulis ulang. */
  scenes: readonly RegenScene[];
  index: number;
  /** Arahan pengguna untuk adegan ini (mis. "lebih santai"). */
  instruction?: string | undefined;
}

const oneLine = (t: string, max = 140) => {
  const flat = t.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
};

/** Prompt untuk menulis ulang SATU adegan dengan konteks seluruh storyboard (adegan lain tidak disentuh). */
export function buildRegenPrompt(input: RegenPromptInput): BuiltPrompt {
  const current = input.scenes[input.index];
  if (!current) throw new PromptError(`Indeks adegan ${input.index} di luar storyboard`);
  const totalSec = Math.round(input.scenes.reduce((n, s) => n + s.targetDurationSec, 0));
  const outline = input.scenes
    .map((s, i) => `${i + 1}. ${i === input.index ? '[current] ' : ''}${oneLine(s.title, 60)} (${s.targetDurationSec}s): ${oneLine(s.visualIntent)}`)
    .join('\n');
  const system = renderTemplate(regenSystem, {
    aspect: input.canvas.aspect,
    audience: input.audience,
    languageName: languageName(input.language),
    theme: themeVars(input.theme),
    wordsPerSec: wordsPerSecond(input.language, input.audience),
  });
  const user = renderTemplate(regenUser, {
    brief: fence('brief', input.brief),
    total: input.scenes.length,
    totalSec,
    outline,
    index: input.index + 1,
    current: fence('current_scene', JSON.stringify(current, null, 2)),
    instruction: input.instruction?.trim() ? fence('instruction', input.instruction.trim()) : '',
  });
  return { system: [{ text: system, cacheable: true }], messages: [{ role: 'user', content: user }] };
}

// ---------- SEGMENT ----------
export interface SegmentPromptInput {
  /** Kalimat naskah (sudah dipecah deterministik), tanpa nomor. */
  sentences: readonly string[];
  canvas: PromptCanvas;
  audience: string;
  language: string;
  theme: PromptTheme;
}

/** ±20 kata per adegan (≈ 7–8 dtk): naskah 120 kata → 5–7 adegan. */
export const WORDS_PER_SCENE = 20;

export function segmentSceneRange(wordCount: number): { min: number; max: number } {
  const target = Math.max(1, Math.round(wordCount / WORDS_PER_SCENE));
  return { min: Math.max(2, target - 1), max: Math.max(3, target + 1) };
}

const wordTotal = (sentences: readonly string[]) => sentences.reduce((n, s) => n + s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length, 0);

export function buildSegmentPrompt(input: SegmentPromptInput): BuiltPrompt {
  const words = wordTotal(input.sentences);
  const { min, max } = segmentSceneRange(words);
  const system = renderTemplate(segmentSystem, {
    aspect: input.canvas.aspect,
    audience: input.audience,
    languageName: languageName(input.language),
    theme: themeVars(input.theme),
    minScenes: min,
    maxScenes: max,
    wordsPerScene: WORDS_PER_SCENE,
  });
  const numbered = input.sentences.map((s, i) => `[${i + 1}] ${s}`).join('\n');
  const user = renderTemplate(segmentUser, {
    sentenceCount: input.sentences.length,
    wordCount: words,
    script: fence('script', numbered),
  });
  return { system: [{ text: system, cacheable: true }], messages: [{ role: 'user', content: user }] };
}

// ---------- SCENE ----------
export interface StoryboardSceneInput {
  title: string;
  layoutHint: string;
  narration: string;
  onScreenText: string;
  visualIntent: string;
}

export interface ScenePromptInput {
  canvas: PromptCanvas;
  theme: PromptTheme;
  index: number;
  total: number;
  scene: StoryboardSceneInput;
  durationInFrames: number;
  wordTimings?: readonly { word: string; frame: number }[];
  prevSummary?: string;
  nextSummary?: string;
  iconCandidates: readonly string[];
  libraryCandidates: readonly string[];
  userAssets: readonly string[];
  /** Tawarkan elemen `code` (Pro; diputuskan main). */
  allowCode?: boolean;
}

/**
 * Blok system berisi segala yang SAMA untuk semua adegan sebuah proyek (kanvas, katalog, tema), ditandai
 * cacheable agar adegan paralel berbagi cache. Isi per-adegan hanya di pesan user. Tidak ada cap waktu/UUID di sini
 * (pembatal cache diam-diam).
 */
export function buildSceneSystemBlock(canvas: PromptCanvas, theme: PromptTheme, allowCode = false): string {
  const units = canvasUnits(canvas);
  const safe = safeRect(canvas);
  const base = renderTemplate(sceneSystem, {
    width: canvas.width,
    height: canvas.height,
    fps: canvas.fps,
    halfW: round(units.w / 2),
    halfH: round(units.h / 2),
    safeHalfW: round(safe.right),
    safeTop: round(safe.top),
    safeBottom: round(safe.bottom),
    theme: themeVars(theme),
    ...catalogVars(allowCode),
    exitWindow: theme.motion.exitFrames,
    minHeadline: 64,
    minBody: 36,
  });
  // Elemen code (Pro) hanya ditawarkan bila main mengizinkan (lisensi + pengaturan); kalau tidak, tak sepatah kata pun.
  return allowCode ? `${base}\n\n${codeSystem.trim()}` : base;
}

export function buildScenePrompt(input: ScenePromptInput): BuiltPrompt {
  const { scene } = input;
  const some = (items: readonly string[]) => (items.length > 0 ? [...items] : '(none)');
  const user = renderTemplate(sceneUser, {
    index: input.index,
    total: input.total,
    durationInFrames: input.durationInFrames,
    durationSec: Math.round((input.durationInFrames / input.canvas.fps) * 10) / 10,
    sb: {
      title: JSON.stringify(scene.title),
      layoutHint: scene.layoutHint,
      narration: fence('narration', scene.narration),
      onScreenText: fence('on_screen_text', scene.onScreenText),
      visualIntent: fence('visual_intent', scene.visualIntent),
    },
    wordTimings:
      input.wordTimings && input.wordTimings.length > 0
        ? input.wordTimings.map((w) => `${w.word.replace(/\s+/g, '_')}@${w.frame}`).join(' ')
        : '(none)',
    prevSummary: input.prevSummary ?? '(none: first scene)',
    nextSummary: input.nextSummary ?? '(none: last scene)',
    theme: { transitions: [...input.theme.motion.transitions] },
    libraryCandidates: some(input.libraryCandidates),
    iconCandidates: some(input.iconCandidates),
    userAssets: some(input.userAssets),
  });
  return {
    system: [{ text: buildSceneSystemBlock(input.canvas, input.theme, input.allowCode === true), cacheable: true }],
    messages: [{ role: 'user', content: user }],
  };
}

// ---------- REPAIR ----------
export interface RepairPromptInput {
  /** Masukan prompt adegan ASLI: blok system ter-cache sama dengan pemanggilan ANIMATE, sehingga repair ikut membaca cache. */
  scene: ScenePromptInput;
  /** Jawaban model yang ditolak (teks mentah) dan sifat kegagalannya. */
  previous: { rawText: string; truncated: boolean; notJson: boolean };
  issues: readonly Issue[];
  round: number;
  maxRounds: number;
}

/** Batas elemen yang diminta saat keluaran sebelumnya terpotong (adegan lebih ringkas muat dalam batas token). */
export const COMPACT_MAX_ELEMENTS = 14;
const PREVIOUS_MAX_CHARS = 60_000;

/**
 * Prompt REPAIR (docs/04 Stage 4): pesan asli adegan, jawaban yang ditolak, daftar masalah (path relatif, nilai yang
 * diizinkan), dan perintah mengembalikan JSON lengkap. Keluaran terpotong/bukan JSON tidak dikirim ulang sebagai
 * jawaban model (tidak ada yang bisa diperbaiki di tempat): model diminta membuat ulang adegan, lebih ringkas bila terpotong.
 */
export function buildRepairPrompt(input: RepairPromptInput): BuiltPrompt {
  const base = buildScenePrompt(input.scene);
  const { previous } = input;
  const problem = previous.truncated
    ? `It was cut off before the JSON ended. Rebuild the scene more compactly: at most ${COMPACT_MAX_ELEMENTS} elements, shorter text, fewer decorative layers.`
    : previous.notJson
      ? 'It was not valid JSON. Answer with a single JSON object and nothing else.'
      : 'It did not pass validation.';
  const user = renderTemplate(repairUser, {
    round: input.round,
    maxRounds: input.maxRounds,
    problem,
    issues: input.issues.length > 0 ? formatIssuesForLLM(input.issues) : '(none listed)',
  });
  const original = base.messages[0]!;
  const messages =
    previous.truncated || previous.notJson || previous.rawText.trim() === ''
      ? [{ role: 'user' as const, content: `${original.content as string}

${user}` }]
      : [original, { role: 'assistant' as const, content: previous.rawText.slice(0, PREVIOUS_MAX_CHARS) }, { role: 'user' as const, content: user }];
  return { system: [...base.system, { text: repairSystem }], messages };
}

// ---------- ILLUSTRATE ----------
export interface IllustratePromptInput {
  description: string;
  /** Nama bagian yang diminta, persis (`part-sail-front`). */
  parts: readonly string[];
  /** Perkiraan rasio lebar/tinggi kotak batas elemen (kosong = bebas, condong persegi/potret). */
  aspect?: number | undefined;
  theme: PromptTheme;
  /** Isi `style-guide.md` tema (garis, shading, rim light, tekstur). */
  styleGuide: string;
  /** Prop SVG contoh (maks. 2) sebagai acuan struktur dan kualitas akhir. */
  examples: readonly string[];
  /** Masalah dari percobaan sebelumnya (gambar ulang). */
  issues?: readonly string[] | undefined;
}

const shapeHint = (aspect: number | undefined): string =>
  aspect === undefined ? 'free (square or portrait works best)' : aspect > 1.15 ? `landscape, about ${aspect.toFixed(1)}:1 (width:height)` : aspect < 0.87 ? `portrait, about 1:${(1 / aspect).toFixed(1)} (width:height)` : 'roughly square';

/** Prompt Stage ILLUSTRATE: gaya & palet tema di blok system (ter-cache), deskripsi prop di pesan user. */
export function buildIllustratePrompt(input: IllustratePromptInput): BuiltPrompt {
  const system = renderTemplate(illustrateSystem, {
    paletteTokens: Object.keys(input.theme.palette),
    theme: { name: input.theme.name },
    styleGuide: input.styleGuide.trim() === '' ? '(no extra style rules: keep a clean, consistent flat-vector look)' : input.styleGuide.trim(),
    examples: input.examples.length > 0 ? input.examples.slice(0, 2).map((svg, i) => `Example ${i + 1}:\n${svg}`).join('\n\n') : '(none)',
  });
  const retry =
    input.issues && input.issues.length > 0
      ? `YOUR PREVIOUS DRAWING WAS REJECTED. Redraw it from scratch fixing every problem:\n${input.issues.map((i) => `- ${i}`).join('\n')}`
      : '';
  const user = renderTemplate(illustrateUser, {
    description: fence('description', input.description),
    parts: input.parts.length > 0 ? [...input.parts] : '(none: a static prop, no movable parts required)',
    shape: shapeHint(input.aspect),
    retry,
  });
  return { system: [{ text: system, cacheable: true }], messages: [{ role: 'user', content: user }] };
}

// ---------- EDIT ----------
export interface EditPromptInput {
  /** Kode bahasa UI, mis. `id`. */
  uiLanguage: string;
  theme: PromptTheme;
  request: string;
  /** Ringkasan JSON proyek (id adegan/elemen + properti penting), disusun pemanggil. */
  projectOutline: string;
  /** Mis. `scene s2, element title` atau `none`. */
  selection?: string;
  /** Tawarkan elemen `code` (Pro; diputuskan main). */
  allowCode?: boolean;
}

export function buildEditPrompt(input: EditPromptInput): BuiltPrompt {
  const editBase = renderTemplate(editSystem, {
    uiLanguageName: languageName(input.uiLanguage),
    theme: themeVars(input.theme),
    ...catalogVars(input.allowCode === true),
  });
  const system = input.allowCode ? `${editBase}\n\n${codeSystem.trim()}` : editBase;
  const user = renderTemplate(editUser, {
    selection: input.selection ?? 'none',
    projectOutline: input.projectOutline,
    request: fence('request', input.request),
  });
  return { system: [{ text: system, cacheable: true }], messages: [{ role: 'user', content: user }] };
}

// ---------- CRITIC ----------
export interface CriticFrameInput {
  pctLabel: string;
  pngBase64: string;
}

export interface CriticPromptInput {
  sceneId: string;
  theme: PromptTheme;
  sceneOutline: string;
  frames: readonly CriticFrameInput[];
}

/** Prompt Stage CRITIC: mengevaluasi 3 frame kunci PNG (25%, 60%, 95%) terhadap rubrik Thumbnail Test. */
export function buildCriticPrompt(input: CriticPromptInput): BuiltPrompt {
  const system = renderTemplate(criticSystem, {
    theme: themeVars(input.theme),
    ...catalogVars(),
  });
  const intro = renderTemplate(criticUser, {
    sceneId: input.sceneId,
    theme: { name: input.theme.name },
    sceneOutline: input.sceneOutline,
  });
  const parts: ContentPart[] = [{ type: 'text', text: intro }];
  for (const frame of input.frames) {
    parts.push({ type: 'text', text: `Keyframe ${frame.pctLabel}:` });
    parts.push({ type: 'image', mediaType: 'image/png', dataBase64: frame.pngBase64 });
  }
  return { system: [{ text: system, cacheable: true }], messages: [{ role: 'user', content: parts }] };
}
