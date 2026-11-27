import {
  type CodeSmokeTester,
  AI_ERROR_MESSAGE_KEY,
  AIError,
  assertAnimateContextTokens,
  autoFixDocument,
  createLibraryIndex,
  customPricingFrom,
  exampleSvgsForTheme,
  generateScenes,
  generateSceneVariations,
  iconKeySet,
  improvePromptAndTitle,
  plan,
  planInputFor,
  regenInputFor,
  regenerateScene,
  runCritic,
  runEdit,
  suggestHooks,
  resolveIllustrationRequests,
  resolveUserLibraryRefs,
  priceFor,
  promptThemeOf,
  resolveThemeColor,
  segment,
  segmentInputFor,
  styleGuideForTheme,
  themeLibraryItemsFor,
  themeValidationIds,
  toStoryboard,
  usageCostUsd,
  type CriticMode,
  type CriticRenderFramesFn,
  type CustomPricing,
  type IllustrationCache,
  type IllustrationRecord,
  type LLMProvider,
  type LibraryItem,
  type SceneResult,
  type Usage,
} from '@gerak/ai';
import { resolveModelsForSettings, activeCustomProfile } from './providerFactory';
import { AppError, type AppErrorData, type ErrorCode, type PromptFormatPresetData, type SettingsData } from '@gerak/ipc-contract';
import type { AssetRefData, ProjectDocumentData, SceneData, SceneElementData, StoryboardSceneData } from '@gerak/scene-spec';
import { newId } from '@gerak/scene-spec';

type QualityMode = 'economy' | 'balanced' | 'max';

export interface PlanJobRequest {
  projectId: string;
  brief?: string | undefined;
  script?: string | undefined;
  durationSec: number;
  audience?: string | undefined;
  language?: string | undefined;
  quality: QualityMode;
  replace: boolean;
}

export interface GenerateJobRequest {
  projectId: string;
  storyboardIds?: string[] | undefined;
  quality: QualityMode;
  criticMode?: CriticMode | undefined;
}

export interface RegenerateJobRequest {
  projectId: string;
  storyboardId: string;
  instruction?: string | undefined;
  quality: QualityMode;
}

export interface ChatEditJobRequest {
  projectId: string;
  message: string;
  focus?: { sceneId?: string | undefined; elementId?: string | undefined } | undefined;
  history: { role: 'user' | 'assistant'; text: string }[];
  uiLanguage: string;
  quality: QualityMode;
}

export interface UsageRow {
  projectId: string | null;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  costUsdEstimate: number;
  task: 'plan' | 'segment' | 'animate' | 'illustrate' | 'critic' | 'regenerate' | 'edit' | 'assist' | 'variations';
}

/** Pengirim event job ke renderer (di produksi: `broadcastEvent('job:*')`). */
export interface JobEmitter {
  progress(jobId: string, stage: string, pct: number, message?: string): void;
  delta(jobId: string, kind: string, payload: unknown): void;
  done(jobId: string, result: unknown): void;
  error(jobId: string, error: AppErrorData): void;
}

export interface PipelineDeps {
  projects: {
    open(id: string): Promise<ProjectDocumentData>;
    save(id: string, doc: ProjectDocumentData): Promise<unknown>;
  };
  settings: () => SettingsData;
  /** Panduan Brand Kit default aktif untuk disisipkan ke prompt perencanaan (T-077). */
  brandKitPrompt?: () => string | undefined;
  /** Penyedia aktif; melempar `AppError` (mis. key belum diisi) → kegagalan langsung di pemanggilan channel. */
  provider: () => Promise<LLMProvider>;
  recordUsage: (row: UsageRow) => void;
  /**
   * AI Illustrator (Stage 3a): tanpa ini permintaan gambar (`source.request`) dibiarkan apa adanya. `register` menyimpan
   * SVG sebagai aset proyek dan mengembalikan referensinya (ditambahkan ke `doc.assets` saat adegan disimpan).
   */
  illustration?: {
    cache: IllustrationCache;
    register(projectId: string, name: string, record: IllustrationRecord): Promise<{ ref: AssetRefData } | undefined>;
  };
  /**
   * Pustaka Saya (T-153): item-nya menjadi kandidat ANIMATE/fallback ILLUSTRATE (T-150); prop `user/...` yang dipilih
   * disalin ke proyek sebagai aset (`importSvg`) sehingga proyek tetap mandiri.
   */
  userLibrary?: {
    items(): Promise<LibraryItem[]>;
    svgOf(id: string): Promise<string | undefined>;
    importSvg(projectId: string, name: string, svg: string): Promise<{ ref: AssetRefData } | undefined>;
  };
  /** Stage CRITIC (Stage 3b): merender 3 keyframe 540 px menjadi PNG; kosong = lewati evaluasi visual. */
  renderFrames?: CriticRenderFramesFn | undefined;
  /** Hak fitur Pro (ADR-008): elemen code hanya ditawarkan/diterima bila Pro. Bawaan: tidak Pro. */
  entitlements?: () => { pro: boolean };
  /** Penguji asap elemen code per generate (jendela tersembunyi); kosong = tanpa uji asap. */
  codeSmoke?: (project: ProjectDocumentData) => CodeSmokeTester & { close(): Promise<void> };
  emit: JobEmitter;
  newJobId?: () => string;
  now?: () => Date;
  log?: { warn(...a: unknown[]): void };
}

export interface PipelineService {
  plan(req: PlanJobRequest): Promise<{ jobId: string }>;
  generateScenes(req: GenerateJobRequest): Promise<{ jobId: string }>;
  regenerateScene(req: RegenerateJobRequest): Promise<{ jobId: string }>;
  /** Edit lewat chat: hasilnya (balasan + patch tervalidasi) dikirim lewat `job:done`; TIDAK menyimpan proyek. */
  chatEdit(req: ChatEditJobRequest): Promise<{ jobId: string }>;
  /** Perbaikan prompt & saran judul (model `light`, T-080/T-169). */
  improvePrompt(req: { brief: string; language?: string; audience?: string; formatPreset?: PromptFormatPresetData }): Promise<{ improvedBrief: string; suggestedTitle: string; rationales: string[] }>;
  /** Skor kekuatan hook 3 detik pertama & 3 alternatif (model `light`, T-169). */
  suggestHooks(req: { narration: string; topic: string; language?: string }): Promise<{ score: number; feedback: string; alternatives: string[] }>;
  /** 3 variasi tata letak/animasi untuk satu adegan storyboard (T-079). */
  generateVariations(req: { projectId: string; storyboardId: string }): Promise<{ variations: Array<{ id: string; label: string; styleNote: string; scene: SceneData }> }>;
  /** Idempoten: job yang sudah selesai atau tak dikenal diabaikan. */
  cancel(jobId: string): void;
  /** Menunggu semua job selesai (tes). */
  whenIdle(): Promise<void>;
}

const MAPPED: Partial<Record<string, ErrorCode>> = {
  AUTH_INVALID: 'AUTH_INVALID',
  QUOTA_EXCEEDED: 'QUOTA_EXCEEDED',
  RATE_LIMITED: 'RATE_LIMITED',
  NETWORK_OFFLINE: 'NETWORK_OFFLINE',
  CANCELLED: 'CANCELLED',
  BAD_REQUEST: 'VALIDATION',
};

/** Error pipeline → `AppErrorData`. Pesan penyedia tidak diteruskan (bisa memuat potongan key/prompt). */
export function toAppError(error: unknown): AppErrorData {
  if (error instanceof AppError) return error.toData();
  if (error instanceof AIError) {
    if (error.code === 'BAD_REQUEST' && /32000|32_000|context|konteks/i.test(error.message)) {
      return new AppError('VALIDATION', 'error.ai.contextTooSmall', false).toData();
    }
    return new AppError(MAPPED[error.code] ?? 'UNKNOWN', AI_ERROR_MESSAGE_KEY[error.code], error.retryable).toData();
  }
  return new AppError('UNKNOWN', 'error.ai.unknown').toData();
}

/** Menyisipkan/mengganti adegan menurut urutan storyboard (adegan tanpa storyboard tetap di tempatnya). */
export function upsertScene(doc: ProjectDocumentData, scene: SceneData): void {
  const existing = doc.scenes.findIndex((s) => s.storyboardId === scene.storyboardId);
  if (existing >= 0) {
    doc.scenes[existing] = scene;
    return;
  }
  const order = (storyboardId: string) => doc.storyboard.find((s) => s.id === storyboardId)?.order ?? Number.MAX_SAFE_INTEGER;
  const mine = order(scene.storyboardId);
  const at = doc.scenes.findIndex((s) => order(s.storyboardId) > mine);
  if (at < 0) doc.scenes.push(scene);
  else doc.scenes.splice(at, 0, scene);
}

const costOf = (usage: Usage, model: string, custom?: CustomPricing): number => {
  const price = priceFor(model, custom);
  return price ? usageCostUsd(usage, price) : 0;
};

const customPricingFor = (s: SettingsData): CustomPricing | undefined => {
  const p = activeCustomProfile(s);
  return p ? customPricingFrom(p.capabilities) : undefined;
};

/** Isi semua elemen code (id → source/props/mode); dua dokumen dengan nilai sama = tidak ada perubahan pada kode. */
const codeSignature = (doc: ProjectDocumentData): string => {
  const out: Record<string, unknown> = {};
  const visit = (els: readonly SceneElementData[]) => {
    for (const e of els) {
      if (e.type === 'code') out[e.id] = { mode: e.mode, source: e.source, props: e.props ?? [] };
      else if (e.type === 'group') visit(e.children);
    }
  };
  doc.scenes.forEach((sc) => visit(sc.elements));
  return JSON.stringify(out);
};

export function createPipelineService(deps: PipelineDeps): PipelineService {
  /** Elemen code (Pro) hanya bila lisensi Pro DAN pengaturan tidak mematikannya (dicek di main, ADR-008). */
  const allowCodeFor = (s: SettingsData) => (deps.entitlements?.().pro ?? false) && s.ai.codeScenes === 'auto';
  const now = deps.now ?? (() => new Date());
  const newJobId = deps.newJobId ?? (() => newId(12));
  const jobs = new Map<string, { controller: AbortController; projectId: string; done: Promise<void> }>();

  const busy = (projectId: string) => [...jobs.values()].some((j) => j.projectId === projectId);

  /** Menjalankan `work` di latar sebagai job: tak ada error yang lolos, semuanya menjadi event `job:error`. */
  function start(projectId: string, work: (jobId: string, signal: AbortSignal) => Promise<unknown>): string {
    const jobId = newJobId();
    const controller = new AbortController();
    const done = (async () => {
      try {
        deps.emit.done(jobId, await work(jobId, controller.signal));
      } catch (e) {
        if (!(e instanceof AIError && e.code === 'CANCELLED')) deps.log?.warn('[ai] job gagal', e instanceof Error ? e.name : 'error');
        deps.emit.error(jobId, toAppError(e));
      } finally {
        jobs.delete(jobId);
      }
    })();
    jobs.set(jobId, { controller, projectId, done });
    return jobId;
  }

  async function startPlan(req: PlanJobRequest) {
    if (busy(req.projectId)) throw new AppError('VALIDATION', 'error.ai.busy');
    const project = await deps.projects.open(req.projectId);
    if (project.scenes.length > 0 && !req.replace) throw new AppError('VALIDATION', 'error.ai.hasScenes');
    const rawText = (req.script ?? req.brief ?? project.meta.brief).trim();
    if (rawText === '') throw new AppError('VALIDATION', 'error.ai.noBrief');
    const brandNote = deps.brandKitPrompt?.();
    const text = brandNote ? `${rawText}\n\n[Brand Kit]\n${brandNote}` : rawText;
    const provider = await deps.provider();
    const s = deps.settings();
    const resolvedModels = resolveModelsForSettings(s, req.quality);
    const customPrice = customPricingFor(s);
    const options = { text, durationSec: req.durationSec, audience: req.audience, language: req.language, quality: req.quality, planModel: resolvedModels.plan };
    const task = req.script !== undefined ? 'segment' : 'plan';
    const model = resolvedModels.plan;

    const jobId = start(req.projectId, async (id, signal) => {
      deps.emit.progress(id, task, 5);
      let drafts;
      let usage: Usage;
      let warnings: unknown[];
      let meta: { title: string; logline: string; musicMood: string; voiceStyle: string };
      if (req.script !== undefined) {
        const r = await segment(provider, segmentInputFor(project, options), signal);
        ({ scenes: drafts, usage, warnings } = r);
        meta = { title: r.title, logline: r.logline, musicMood: r.musicMood, voiceStyle: r.voiceStyle };
      } else {
        const expected = Math.max(1, Math.round(req.durationSec / 5));
        const r = await plan(provider, planInputFor(project, options), {
          signal,
          onScene: (index, scene) => {
            deps.emit.delta(id, 'storyboard-scene', { index, title: scene.title });
            deps.emit.progress(id, 'plan', Math.min(90, 10 + Math.round((80 * (index + 1)) / expected)));
          },
        });
        drafts = r.output.scenes;
        usage = r.usage;
        warnings = r.warnings;
        meta = { title: r.output.title, logline: r.output.logline, musicMood: r.output.musicMood, voiceStyle: r.output.voiceStyle };
      }
      deps.recordUsage({ projectId: req.projectId, provider: provider.id, model, inputTokens: usage.input, outputTokens: usage.output, cachedTokens: usage.cacheRead ?? 0, costUsdEstimate: costOf(usage, model, customPrice), task });

      // Baca ulang dari disk tepat sebelum menulis: pengguna bisa saja mengedit proyek selama AI bekerja.
      const fresh = await deps.projects.open(req.projectId);
      fresh.storyboard = toStoryboard(drafts);
      fresh.scenes = [];
      if (fresh.meta.brief.trim() === '' && req.script === undefined) fresh.meta.brief = text;
      await deps.projects.save(req.projectId, fresh);
      deps.emit.progress(id, task, 100);
      return { kind: 'plan' as const, ...meta, sceneCount: fresh.storyboard.length, warnings };
    });
    return { jobId };
  }

  async function buildSceneContext(project: ProjectDocumentData) {
    const icons = await iconKeySet();
    const themeLibIds = themeValidationIds();
    const userItems = (await deps.userLibrary?.items()) ?? [];
    const themeItems = themeLibraryItemsFor(project.settings.themeId);
    const allLibraryItems = [...themeItems, ...userItems];
    const validation = {
      icons,
      resolveColor: (c: string) => resolveThemeColor(c, project.settings.themeId),
      libraryIds: {
        ...themeLibIds,
        illustration: new Set([...(themeLibIds.illustration ?? []), ...userItems.map((u) => u.id)]),
      },
    };
    const library = allLibraryItems.length > 0 ? createLibraryIndex(allLibraryItems) : undefined;
    return { validation, library };
  }

  async function startGenerate(req: GenerateJobRequest) {
    if (busy(req.projectId)) throw new AppError('VALIDATION', 'error.ai.busy');
    const project = await deps.projects.open(req.projectId);
    if (project.storyboard.length === 0) throw new AppError('VALIDATION', 'error.ai.noStoryboard');
    const ordered = [...project.storyboard].sort((a, b) => a.order - b.order);
    const wanted = req.storyboardIds ? new Set(req.storyboardIds) : undefined;
    if (wanted) for (const id of wanted) if (!ordered.some((s) => s.id === id)) throw new AppError('NOT_FOUND', 'error.ai.storyboardMissing');
    const targets = ordered.filter((s) => !wanted || wanted.has(s.id));
    const provider = await deps.provider();
    try {
      assertAnimateContextTokens(provider.capabilities);
    } catch {
      throw new AppError('VALIDATION', 'error.ai.contextTooSmall');
    }
    const s = deps.settings();
    const resolvedModels = resolveModelsForSettings(s, req.quality);
    const customPrice = customPricingFor(s);
    const model = resolvedModels.scene;
    const { validation, library } = await buildSceneContext(project);

    const jobId = start(req.projectId, async (id, signal) => {
      const total = targets.length;
      let finished = 0;
      const counts = { ready: 0, error: 0, cancelled: 0 };
      const readySceneIds: string[] = [];
      // Penulisan diserialkan; tiap penulisan membaca proyek terbaru dari disk lalu hanya mengubah adegan miliknya.
      let chain: Promise<void> = Promise.resolve();
      let persistError: unknown;
      const persist = (result: SceneResult, scene: SceneData, assets: readonly AssetRefData[]) => {
        if (result.status === 'ready') readySceneIds.push(scene.id);
        chain = chain
          .then(async () => {
            const fresh = await deps.projects.open(req.projectId);
            const sb = fresh.storyboard.find((x) => x.id === result.storyboardId);
            if (!sb) return; // storyboard dihapus pengguna selama generasi
            upsertScene(fresh, scene);
            for (const vo of fresh.audio.voiceover) {
              if (vo.sceneId === scene.storyboardId) vo.sceneId = scene.id;
            }
            for (const ref of assets) if (!fresh.assets.some((a) => a.id === ref.id)) fresh.assets.push(ref);
            sb.status = result.status === 'ready' ? 'ready' : 'error';
            await deps.projects.save(req.projectId, fresh);
          })
          // Satu kegagalan tulis tidak boleh membuat adegan lain hilang; dilaporkan di akhir sebagai error job.
          .catch((e: unknown) => {
            persistError ??= e;
          });
      };
      /** Pekerjaan per adegan setelah ANIMATE+REPAIR (ilustrasi, auto-fix, simpan); berjalan bersamaan antar adegan. */
      const processing: Promise<void>[] = [];

      const finishScene = async (result: Exclude<SceneResult, { status: 'cancelled' }>) => {
        const sb = project.storyboard.find((x) => x.id === result.storyboardId) as StoryboardSceneData;
        let scene = result.scene;
        const assets: AssetRefData[] = [];
        let illustrations: { drawn: number; cached: number; fallbacks: number; failures: number } | undefined;
        if (result.status === 'ready' && deps.illustration) {
          const il = deps.illustration;
          const r = await resolveIllustrationRequests(provider, scene, {
            theme: promptThemeOf(project),
            styleGuide: styleGuideForTheme(project.settings.themeId),
            examples: exampleSvgsForTheme(project.settings.themeId),
            mode: req.quality,
            model,
            cache: il.cache,
            ...(library ? { library } : {}),
            signal,
            register: async (name, record) => {
              const saved = await il.register(req.projectId, name, record);
              if (!saved) return undefined;
              assets.push(saved.ref);
              return { assetId: saved.ref.id };
            },
          });
          scene = r.warnings.length > 0 ? { ...r.scene, validation: { warnings: [...(r.scene.validation?.warnings ?? []), ...r.warnings].map((w) => w.slice(0, 300)).slice(0, 50) } } : r.scene;
          if (r.drawn + r.cached + r.fallbacks + r.failures > 0) illustrations = { drawn: r.drawn, cached: r.cached, fallbacks: r.fallbacks, failures: r.failures };
          if (r.usage.input + r.usage.output > 0) {
            deps.recordUsage({ projectId: req.projectId, provider: provider.id, model, inputTokens: r.usage.input, outputTokens: r.usage.output, cachedTokens: r.usage.cacheRead ?? 0, costUsdEstimate: costOf(r.usage, model, customPrice), task: 'illustrate' });
          }
        }
        if (result.status === 'ready' && deps.userLibrary) {
          const ul = deps.userLibrary;
          const r = await resolveUserLibraryRefs(scene, {
            svgOf: (libraryId) => ul.svgOf(libraryId),
            register: async (name, svg) => {
              const saved = await ul.importSvg(req.projectId, name, svg);
              if (!saved) return undefined;
              assets.push(saved.ref);
              return { assetId: saved.ref.id };
            },
          });
          scene = r.warnings.length > 0 ? { ...r.scene, validation: { warnings: [...(r.scene.validation?.warnings ?? []), ...r.warnings].map((w) => w.slice(0, 300)).slice(0, 50) } } : r.scene;
        }
        // Auto-fix deterministik hanya untuk adegan hasil AI; adegan cadangan sudah aman.
        if (result.status === 'error') {
          deps.log?.warn('[ai] adegan gagal dibuat', {
            storyboardId: result.storyboardId,
            reason: result.reason,
            ...(result.error ? { code: result.error.code, status: result.error.status, detail: result.error.message.slice(0, 200) } : {}),
            ...(result.issues?.length ? { firstIssue: `${result.issues[0]!.path}: ${result.issues[0]!.message}`.slice(0, 200) } : {}),
          });
        }
        const fixed = result.status === 'ready' ? autoFixDocument({ ...project, assets: [...project.assets, ...assets], storyboard: [sb], scenes: [scene] }, validation) : undefined;
        scene = fixed?.doc.scenes[0] ?? scene;
        deps.recordUsage({ projectId: req.projectId, provider: provider.id, model, inputTokens: result.usage.input, outputTokens: result.usage.output, cachedTokens: result.usage.cacheRead ?? 0, costUsdEstimate: costOf(result.usage, model, customPrice), task: 'animate' });
        persist(result, scene, assets);
        await chain;
        deps.emit.delta(id, 'scene-result', {
          index: result.index,
          storyboardId: result.storyboardId,
          status: result.status,
          repairRounds: result.repairRounds,
          sceneId: scene.id,
          fixes: fixed?.fixes.length ?? 0,
          ...(illustrations ? { illustrations } : {}),
        });
      };

      deps.emit.progress(id, 'animate', 2, `0/${total}`);
      const allowCode = allowCodeFor(s);
      const smoke = allowCode ? deps.codeSmoke?.(project) : undefined;
      try {
      await generateScenes(
        provider,
        {
          project,
          theme: promptThemeOf(project),
          scenes: targets.map((t) => {
            const oldScene = project.scenes.find((sc) => sc.storyboardId === t.id);
            const vo = project.audio.voiceover.find((v) => v.sceneId === t.id || (oldScene && v.sceneId === oldScene.id));
            return {
              storyboardId: t.id,
              ...(vo ? { durationInFrames: vo.durationInFrames } : {}),
              ...(vo?.words ? { wordTimings: vo.words.map((w) => ({ word: w.text, frame: w.startFrame })) } : {}),
            };
          }),
          mode: req.quality,
          model,
          concurrency: s.ai.maxParallel,
          validation,
          ...(library ? { library } : {}),
          now,
          ...(allowCode ? { allowCode: true } : {}),
          ...(smoke ? { codeSmoke: smoke } : {}),
        },
        {
          signal,
          onRepairRound: (_index, round) => deps.emit.progress(id, 'repair', Math.round((finished / total) * 100), `ulang ${round}`),
          onSceneResult: (result) => {
            finished += 1;
            counts[result.status] += 1;
            deps.emit.progress(id, 'animate', Math.min(99, Math.round((finished / total) * 100)), `${finished}/${total}`);
            if (result.status === 'cancelled') {
              deps.emit.delta(id, 'scene-result', { index: result.index, storyboardId: result.storyboardId, status: 'cancelled', repairRounds: 0, fixes: 0 });
              return;
            }
            processing.push(
              finishScene(result).catch((e: unknown) => {
                persistError ??= e;
              }),
            );
          },
        },
      );
      } finally {
        await smoke?.close();
      }
      await Promise.all(processing);
      await chain;
      if (persistError !== undefined) throw persistError;

      const criticMode = req.criticMode ?? s.ai.criticMode;
      let criticSummary: { reviewed: number; patched: number; reverted: number; skippedReason?: string } | undefined;
      if (deps.renderFrames && criticMode !== 'off' && readySceneIds.length > 0) {
        deps.emit.progress(id, 'critic', 92);
        const latest = await deps.projects.open(req.projectId);
        const cr = await runCritic(
          provider,
          {
            project: latest,
            sceneIds: readySceneIds,
            theme: promptThemeOf(latest),
            renderFrames: deps.renderFrames,
            quality: req.quality,
            criticMode,
            model,
            validation,
          },
          { signal },
        );
        if (cr.usage.input + cr.usage.output > 0) {
          deps.recordUsage({ projectId: req.projectId, provider: provider.id, model, inputTokens: cr.usage.input, outputTokens: cr.usage.output, cachedTokens: cr.usage.cacheRead ?? 0, costUsdEstimate: costOf(cr.usage, model, customPrice), task: 'critic' });
        }
        const patchedScenes = cr.results.filter((r) => r.patched);
        if (patchedScenes.length > 0) {
          const fresh = await deps.projects.open(req.projectId);
          for (const patched of patchedScenes) upsertScene(fresh, patched.scene);
          await deps.projects.save(req.projectId, fresh);
        }
        criticSummary = {
          reviewed: cr.results.length,
          patched: patchedScenes.length,
          reverted: cr.results.filter((r) => r.reverted).length,
          ...(cr.skippedReason ? { skippedReason: cr.skippedReason } : {}),
        };
      }

      deps.emit.progress(id, 'animate', 100, `${total}/${total}`);
      return { kind: 'scenes' as const, ...counts, total, ...(criticSummary ? { critic: criticSummary } : {}) };
    });
    return { jobId };
  }

  async function startRegenerate(req: RegenerateJobRequest) {
    if (busy(req.projectId)) throw new AppError('VALIDATION', 'error.ai.busy');
    const project = await deps.projects.open(req.projectId);
    const s = deps.settings();
    const resolvedModels = resolveModelsForSettings(s, req.quality);
    const customPrice = customPricingFor(s);
    const input = regenInputFor(project, req.storyboardId, { instruction: req.instruction, quality: req.quality, model: resolvedModels.plan });
    if (!input) throw new AppError('NOT_FOUND', 'error.ai.storyboardMissing');
    const provider = await deps.provider();
    const model = resolvedModels.plan;
    const jobId = start(req.projectId, async (id, signal) => {
      deps.emit.progress(id, 'regenerate', 10);
      const r = await regenerateScene(provider, input, signal);
      deps.recordUsage({ projectId: req.projectId, provider: provider.id, model, inputTokens: r.usage.input, outputTokens: r.usage.output, cachedTokens: r.usage.cacheRead ?? 0, costUsdEstimate: costOf(r.usage, model, customPrice), task: 'regenerate' });
      // Baca ulang dari disk: pengguna bisa mengedit adegan lain selama AI bekerja; hanya adegan target yang diganti.
      const fresh = await deps.projects.open(req.projectId);
      const sb = fresh.storyboard.find((x) => x.id === req.storyboardId);
      if (!sb) throw new AppError('NOT_FOUND', 'error.ai.storyboardMissing');
      sb.title = r.scene.title;
      sb.narration = r.scene.narration;
      if (r.scene.onScreenText) sb.onScreenText = r.scene.onScreenText;
      else delete sb.onScreenText;
      sb.visualIntent = r.scene.visualIntent;
      if (r.scene.layoutHint) sb.layoutHint = r.scene.layoutHint;
      else delete sb.layoutHint;
      sb.targetDurationSec = r.scene.targetDurationSec;
      // Animasi lama untuk adegan ini kini tidak sesuai dengan teksnya: tandai perlu dibuat ulang (adegan animasi tidak dihapus).
      sb.status = 'draft';
      await deps.projects.save(req.projectId, fresh);
      deps.emit.progress(id, 'regenerate', 100);
      return { kind: 'regenerate' as const, storyboardId: req.storyboardId, warnings: r.warnings };
    });
    return { jobId };
  }

  async function startChatEdit(req: ChatEditJobRequest) {
    if (busy(req.projectId)) throw new AppError('VALIDATION', 'error.ai.busy');
    const project = await deps.projects.open(req.projectId);
    if (project.scenes.length === 0) throw new AppError('VALIDATION', 'error.ai.noScenes');
    const provider = await deps.provider();
    const s = deps.settings();
    const resolvedModels = resolveModelsForSettings(s, req.quality);
    const customPrice = customPricingFor(s);
    const model = resolvedModels.edit;
    const jobId = start(req.projectId, async (id, signal) => {
      deps.emit.progress(id, 'edit', 10);
      const allowCode = allowCodeFor(s);
      const r = await runEdit(
        provider,
        { project, request: req.message, focus: req.focus, history: req.history, uiLanguage: req.uiLanguage, mode: req.quality, model, allowCode },
        { signal, onReply: (text) => deps.emit.delta(id, 'reply', { text }) },
      );
      // Token sudah terpakai: catat dulu, baru tolak. Tanpa izin (Gratis/dimatikan) kode tidak boleh dibuat maupun diubah.
      deps.recordUsage({ projectId: req.projectId, provider: provider.id, model, inputTokens: r.usage.input, outputTokens: r.usage.output, cachedTokens: r.usage.cacheRead ?? 0, costUsdEstimate: costOf(r.usage, model, customPrice), task: 'edit' });
      if (!allowCode && codeSignature(r.doc) !== codeSignature(project)) throw new AppError('PRO_REQUIRED', 'error.ai.codeScenePro');
      deps.emit.progress(id, 'edit', 100);
      return { kind: 'edit' as const, reply: r.reply, scope: r.scope, patch: r.ops, ...(r.needsRegenerate ? { needsRegenerate: r.needsRegenerate } : {}), repaired: r.repaired };
    });
    return { jobId };
  }

  async function improvePrompt(req: { brief: string; language?: string; audience?: string; formatPreset?: PromptFormatPresetData }) {
    const provider = await deps.provider();
    const s = deps.settings();
    const resolvedModels = resolveModelsForSettings(s, 'balanced');
    const customPrice = customPricingFor(s);
    const model = resolvedModels.light;
    const out = await improvePromptAndTitle(provider, {
      brief: req.brief,
      language: req.language ?? s.locale,
      audience: req.audience,
      formatPreset: req.formatPreset ?? 'none',
      mode: 'balanced',
      model,
    });
    deps.recordUsage({
      projectId: null,
      provider: provider.id,
      model,
      inputTokens: out.usage.input,
      outputTokens: out.usage.output,
      cachedTokens: out.usage.cacheRead ?? 0,
      costUsdEstimate: costOf(out.usage, model, customPrice),
      task: 'assist',
    });
    return out.result;
  }

  async function handleSuggestHooks(req: { narration: string; topic: string; language?: string }) {
    const provider = await deps.provider();
    const s = deps.settings();
    const resolvedModels = resolveModelsForSettings(s, 'balanced');
    const customPrice = customPricingFor(s);
    const model = resolvedModels.light;
    const out = await suggestHooks(provider, {
      narration: req.narration,
      topic: req.topic,
      language: req.language ?? s.locale,
      mode: 'balanced',
      model,
    });
    deps.recordUsage({
      projectId: null,
      provider: provider.id,
      model,
      inputTokens: out.usage.input,
      outputTokens: out.usage.output,
      cachedTokens: out.usage.cacheRead ?? 0,
      costUsdEstimate: costOf(out.usage, model, customPrice),
      task: 'assist',
    });
    return out.result;
  }

  async function generateVariations(req: { projectId: string; storyboardId: string }) {
    const project = await deps.projects.open(req.projectId);
    const provider = await deps.provider();
    const s = deps.settings();
    const resolvedModels = resolveModelsForSettings(s, 'balanced');
    const customPrice = customPricingFor(s);
    const model = resolvedModels.scene;
    const { validation, library } = await buildSceneContext(project);
    const out = await generateSceneVariations(provider, {
      project,
      storyboardId: req.storyboardId,
      theme: promptThemeOf(project),
      library,
      validation,
      mode: 'balanced',
      model,
    });
    deps.recordUsage({
      projectId: req.projectId,
      provider: provider.id,
      model,
      inputTokens: out.usage.input,
      outputTokens: out.usage.output,
      cachedTokens: out.usage.cacheRead ?? 0,
      costUsdEstimate: costOf(out.usage, model, customPrice),
      task: 'variations',
    });
    return { variations: out.variations };
  }

  return {
    chatEdit: startChatEdit,
    regenerateScene: startRegenerate,
    plan: startPlan,
    generateScenes: startGenerate,
    improvePrompt,
    suggestHooks: handleSuggestHooks,
    generateVariations,
    cancel: (jobId) => jobs.get(jobId)?.controller.abort(),
    whenIdle: async () => {
      await Promise.all([...jobs.values()].map((j) => j.done));
    },
  };
}
