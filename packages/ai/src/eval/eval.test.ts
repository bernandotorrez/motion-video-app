import { describe, expect, it } from 'vitest';
import { EVAL_BRIEFS } from './briefs30';
import { createOfflineEvalProvider, formatEvalMarkdownReport, runEvalSuite } from './runner';

describe('T-084: 30-brief AI eval suite & Markdown report', () => {
  it('memuat 30 brief beragam lintas 12 tema dan 4 rasio dengan tingkat valid >= 98%', async () => {
    expect(EVAL_BRIEFS).toHaveLength(30);
    const provider = createOfflineEvalProvider();
    const report = await runEvalSuite(provider, EVAL_BRIEFS, { modelLabel: 'offline-replay' });
    expect(report.total).toBe(30);
    expect(report.validRatePct).toBeGreaterThanOrEqual(98);

    const md = formatEvalMarkdownReport(report);
    expect(md).toContain('# Laporan Evaluasi AI Gerak Studio');
    expect(md).toContain('PASS (>= 98%)');
    expect(md).toContain('| b30 |');
  });
});
