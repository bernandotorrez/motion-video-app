import { createEmptyProject, validateDocument, type ValidationContext } from '@gerak/scene-spec';
import { autoFixDocument } from '../lint/autofix';
import type { LLMProvider } from '../providers/types';
import { plan, toStoryboard } from '../stages/plan';
import { generateScenes } from '../stages/repair';
import { canvasOfProject, promptThemeOf, resolveThemeColor } from '../pipeline';
import type { EvalBriefCase } from './briefs30';

export interface EvalCaseOutcome {
  id: string;
  themeId: string;
  aspect: string;
  validFirstTry: boolean;
  validAfterRepair: boolean;
  autoFixes: number;
  warnings: number;
  tokens: number;
}

export interface EvalSuiteReport {
  model: string;
  total: number;
  validFirstTryCount: number;
  validAfterRepairCount: number;
  validRatePct: number;
  avgAutoFixes: number;
  totalTokens: number;
  outcomes: EvalCaseOutcome[];
}

/**
 * Menjalankan evaluasi pipeline AI (`PLAN` -> `ANIMATE` -> `REPAIR` -> `autoFixDocument`) atas 30 brief acuan (T-084).
 */
export async function runEvalSuite(
  provider: LLMProvider,
  briefs: readonly EvalBriefCase[],
  opts: { modelLabel?: string; validation?: ValidationContext } = {},
): Promise<EvalSuiteReport> {
  const outcomes: EvalCaseOutcome[] = [];
  let totalTokens = 0;
  let sumFixes = 0;

  for (const item of briefs) {
    const project = createEmptyProject({
      id: `eval-${item.id}`,
      title: item.title,
      brief: item.brief,
      language: item.language,
      aspect: item.aspect,
      themeId: item.themeId,
    });

    const theme = promptThemeOf(project);
    const planned = await plan(provider, {
      brief: item.brief,
      durationSec: item.durationSec,
      canvas: canvasOfProject(project),
      theme,
      audience: item.language === 'en' ? 'general' : 'umum',
      language: item.language,
    });
    project.storyboard = toStoryboard(planned.output.scenes);
    let caseTokens = planned.usage.input + planned.usage.output;

    const validation: ValidationContext = {
      resolveColor: (c) => resolveThemeColor(c, item.themeId),
      ...(opts.validation ?? {}),
    };

    const generated = await generateScenes(provider, {
      project,
      scenes: project.storyboard.slice(0, 1).map((sb) => ({ storyboardId: sb.id })),
      theme,
      validation,
    });

    caseTokens += generated.usage.input + generated.usage.output;
    totalTokens += caseTokens;

    const first = generated.results[0];
    const validFirstTry = first?.status === 'ready' && first.repairRounds === 0;
    const readyScenes = generated.results.filter((r) => r.status === 'ready').map((r) => r.scene);
    const fixed = autoFixDocument({ ...project, scenes: readyScenes }, validation);
    sumFixes += fixed.fixes.length;

    let validAfterRepair = false;
    let warnings = 0;
    if (fixed.doc.scenes.length > 0) {
      const check = validateDocument(fixed.doc, validation);
      validAfterRepair = check.ok;
      warnings = check.warnings.length;
    }

    outcomes.push({
      id: item.id,
      themeId: item.themeId,
      aspect: item.aspect,
      validFirstTry,
      validAfterRepair,
      autoFixes: fixed.fixes.length,
      warnings,
      tokens: caseTokens,
    });
  }

  const total = outcomes.length;
  const validFirstTryCount = outcomes.filter((o) => o.validFirstTry).length;
  const validAfterRepairCount = outcomes.filter((o) => o.validAfterRepair).length;
  const validRatePct = total === 0 ? 0 : Math.round((validAfterRepairCount / total) * 1000) / 10;

  return {
    model: opts.modelLabel ?? provider.id,
    total,
    validFirstTryCount,
    validAfterRepairCount,
    validRatePct,
    avgAutoFixes: total === 0 ? 0 : Math.round((sumFixes / total) * 100) / 100,
    totalTokens,
    outcomes,
  };
}

/** Penyedia deterministik offline untuk menguji kelulusan pipeline 30 brief tanpa panggilan API berbayar. */
export function createOfflineEvalProvider(): LLMProvider {
  const planJson = JSON.stringify({
    title: 'Video Uji Evaluasi',
    logline: 'Ringkasan evaluasi deterministik 30 brief.',
    musicMood: 'upbeat',
    voiceStyle: 'natural',
    scenes: [
      {
        title: 'Adegan Pembuka',
        narration: 'Fakta cepat yang menarik perhatian penonton dalam tiga detik.',
        onScreenText: 'Fakta Utama',
        visualIntent: 'Judul besar dengan kontras kuat',
        layoutHint: 'title',
        targetDurationSec: 5,
      },
    ],
  });
  const sceneObj = {
    name: 'Adegan 1',
    recipe: 'quote-kinetic',
    durationInFrames: 150,
    durationLocked: false,
    background: { kind: 'solid', color: '#0F172A' },
    ambient: [],
    elements: [
      {
        id: 'eval-txt',
        type: 'text',
        name: 'Judul Eval',
        from: 0,
        text: 'Judul Uji',
        style: { font: 'Plus Jakarta Sans', size: 64, weight: 700, align: 'center', color: '#F8FAFC', lineHeight: 1.2 },
        transform: { x: 0, y: 0, width: 700 },
      },
    ],
  };

  return {
    id: 'anthropic',
    capabilities: { streaming: true, structured: 'json_schema', vision: true, webSearch: false, promptCaching: true },
    async listModels() {
      return [];
    },
    async testKey() {
      return { ok: true };
    },
    async *stream() {
      yield { type: 'done' as const, usage: { input: 0, output: 0 }, stopReason: 'end_turn' as const };
    },
    async *streamStructured() {
      yield { type: 'text' as const, text: planJson };
      yield { type: 'done' as const, usage: { input: 100, output: 60 }, stopReason: 'end_turn' as const };
    },
    async structured() {
      return {
        data: sceneObj,
        rawText: JSON.stringify(sceneObj),
        usage: { input: 200, output: 120 },
        stopReason: 'end_turn' as const,
      };
    },
  };
}

/** Menghasilkan laporan evaluasi dalam format Markdown untuk CI / review kualitas AI (T-084). */
export function formatEvalMarkdownReport(report: EvalSuiteReport): string {
  const status = report.validRatePct >= 98 ? 'PASS (>= 98%)' : 'BELOW TARGET (< 98%)';
  const lines = [
    `# Laporan Evaluasi AI Gerak Studio`,
    ``,
    `- **Model / Adapter:** ${report.model}`,
    `- **Total Brief:** ${report.total}`,
    `- **Valid Lulus Awal:** ${report.validFirstTryCount}/${report.total}`,
    `- **Valid Setelah REPAIR:** ${report.validAfterRepairCount}/${report.total} (${report.validRatePct}%) — **${status}**`,
    `- **Rata-rata AutoFix:** ${report.avgAutoFixes} per brief`,
    `- **Total Token:** ${report.totalTokens.toLocaleString()}`,
    ``,
    `| ID | Tema | Rasio | Awal | Akhir | AutoFix | Peringatan | Token |`,
    `| --- | --- | --- | --- | --- | ---: | ---: | ---: |`,
    ...report.outcomes.map(
      (o) =>
        `| ${o.id} | ${o.themeId} | ${o.aspect} | ${o.validFirstTry ? 'OK' : 'Repair'} | ${o.validAfterRepair ? 'Valid' : 'Fail'} | ${o.autoFixes} | ${o.warnings} | ${o.tokens} |`,
    ),
    ``,
  ];
  return lines.join('\n');
}
