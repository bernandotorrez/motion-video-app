import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase } from './database';
import { projects, usage } from './schema';
import { summarizeUsage } from './usageService';

const dirs: string[] = [];
const handles: ReturnType<typeof openDatabase>[] = [];

afterEach(() => {
  while (handles.length) handles.pop()?.close();
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe('usageService (T-083)', () => {
  it('mengelompokkan token dan perkiraan biaya per bulan dan per proyek', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gerak-usage-'));
    dirs.push(dir);
    const dbh = openDatabase(join(dir, 'app.sqlite'));
    handles.push(dbh);

    dbh.db
      .insert(projects)
      .values({
        id: 'proj-1',
        title: 'Sejarah Sriwijaya',
        path: join(dir, 'proj-1'),
        aspect: '9:16',
        durationSec: 30,
        themeId: 'flat-2d',
        createdAt: '2026-11-01T10:00:00.000Z',
        updatedAt: '2026-11-01T10:00:00.000Z',
      })
      .run();

    dbh.db
      .insert(usage)
      .values([
        {
          projectId: 'proj-1',
          provider: 'anthropic',
          model: 'claude-sonnet-5-5',
          inputTokens: 1000,
          outputTokens: 500,
          cachedTokens: 0,
          costUsdEstimate: 0.015,
          createdAt: '2026-11-10T10:00:00.000Z',
          task: 'plan',
        },
        {
          projectId: null,
          provider: 'google',
          model: 'gemini-2.5-flash-lite',
          inputTokens: 200,
          outputTokens: 100,
          cachedTokens: 0,
          costUsdEstimate: 0.001,
          createdAt: '2026-10-20T10:00:00.000Z',
          task: 'assist',
        },
      ])
      .run();

    const summary = summarizeUsage(dbh.db);
    expect(summary.totalUsd).toBeCloseTo(0.016, 6);
    expect(summary.totalInputTokens).toBe(1200);
    expect(summary.totalOutputTokens).toBe(600);
    expect(summary.byMonth.map((m) => m.month)).toEqual(['2026-11', '2026-10']);
    expect(summary.byProject[0]?.title).toBe('Sejarah Sriwijaya');
    expect(summary.byProject[1]?.title).toBe('Asisten Prompt / Umum');
  });
});
