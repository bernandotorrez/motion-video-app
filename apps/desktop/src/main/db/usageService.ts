import type { UsageSummaryResultData } from '@gerak/ipc-contract';
import type { AppDb } from './database';
import { projects, usage } from './schema';

export function summarizeUsage(db: AppDb): UsageSummaryResultData {
  const usageRows = db.select().from(usage).all();
  const projectRows = db.select({ id: projects.id, title: projects.title }).from(projects).all();
  const titleMap = new Map(projectRows.map((p) => [p.id, p.title]));

  let totalUsd = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;

  const monthMap = new Map<
    string,
    { month: string; calls: number; inputTokens: number; outputTokens: number; costUsd: number }
  >();
  const projectMap = new Map<
    string,
    { projectId: string; title: string; calls: number; inputTokens: number; outputTokens: number; costUsd: number }
  >();

  for (const r of usageRows) {
    totalUsd += r.costUsdEstimate;
    totalInputTokens += r.inputTokens;
    totalOutputTokens += r.outputTokens;

    const month = r.createdAt.slice(0, 7) || 'unknown';
    const curMonth = monthMap.get(month) ?? {
      month,
      calls: 0,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
    };
    curMonth.calls += 1;
    curMonth.inputTokens += r.inputTokens;
    curMonth.outputTokens += r.outputTokens;
    curMonth.costUsd += r.costUsdEstimate;
    monthMap.set(month, curMonth);

    const pid = r.projectId ?? '__general__';
    const curProj = projectMap.get(pid) ?? {
      projectId: pid,
      title: r.projectId ? (titleMap.get(r.projectId) ?? r.projectId) : 'Asisten Prompt / Umum',
      calls: 0,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
    };
    curProj.calls += 1;
    curProj.inputTokens += r.inputTokens;
    curProj.outputTokens += r.outputTokens;
    curProj.costUsd += r.costUsdEstimate;
    projectMap.set(pid, curProj);
  }

  return {
    totalUsd,
    totalInputTokens,
    totalOutputTokens,
    byMonth: [...monthMap.values()].sort((a, b) => b.month.localeCompare(a.month)),
    byProject: [...projectMap.values()].sort((a, b) => b.costUsd - a.costUsd),
  };
}
