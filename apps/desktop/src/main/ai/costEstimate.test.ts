import { CLAUDE_MODELS, GEMINI_MODELS } from '@gerak/ai';
import { CostEstimateData, Settings } from '@gerak/ipc-contract';
import { describe, expect, it } from 'vitest';
import { estimateForSettings } from './costEstimate';

const input = { brief: 'Video tentang koperasi desa', durationSec: 30, quality: 'balanced' as const };
const settingsWith = (ai: Record<string, unknown>) => Settings.parse({ ai });

describe('estimateForSettings', () => {
  it('hasil nyata lolos skema output channel (jika tidak, IPC menolaknya di runtime)', () => {
    const all = [
      settingsWith({}),
      settingsWith({ provider: 'google' }),
      settingsWith({ provider: 'custom', activeProfileId: 'p', profiles: [{ id: 'p', name: 'P', protocol: 'openai-chat', baseUrl: 'https://x.example/v1', models: { plan: 'a', scene: 'b', edit: 'c', light: 'd' } }] }),
    ];
    for (const s of all) expect(() => CostEstimateData.parse(estimateForSettings(input, s))).not.toThrow();
  });

  it('Anthropic bawaan: memakai harga tabel', () => {
    const e = estimateForSettings(input, settingsWith({}));
    expect(e.usd).toBeDefined();
    expect(e.stages[1]?.model).toBe(CLAUDE_MODELS.sonnet);
  });

  it('model di settings menimpa default', () => {
    const e = estimateForSettings(input, settingsWith({ models: { scene: CLAUDE_MODELS.opus } }));
    expect(e.stages[1]?.model).toBe(CLAUDE_MODELS.opus);
  });

  it('kualitas Hemat lebih murah daripada Maksimal', () => {
    const s = settingsWith({});
    const cheap = estimateForSettings({ ...input, quality: 'economy' }, s).usd!.expected;
    const dear = estimateForSettings({ ...input, quality: 'max' }, s).usd!.expected;
    expect(cheap).toBeLessThan(dear);
  });

  const profile = (capabilities?: Record<string, unknown>) => ({
    id: 'sumopod',
    name: 'Sumopod',
    protocol: 'openai-chat',
    baseUrl: 'https://ai.sumopod.com/v1',
    models: { plan: 'm-plan', scene: 'm-scene', edit: 'm-edit', light: 'm-light' },
    ...(capabilities ? { capabilities } : {}),
  });

  it('profil kustom dengan harga isian: memakai nama model & harga profil', () => {
    const s = settingsWith({ provider: 'custom', activeProfileId: 'sumopod', profiles: [profile({ pricing: { inputPerMTok: 1, outputPerMTok: 4, currency: 'USD' } })] });
    const e = estimateForSettings(input, s);
    expect(e.stages[1]?.model).toBe('m-scene');
    expect(e.usd).toBeDefined();
  });

  it('profil kustom tanpa harga: tidak ada angka uang', () => {
    const s = settingsWith({ provider: 'custom', activeProfileId: 'sumopod', profiles: [profile()] });
    const e = estimateForSettings(input, s);
    expect(e.usd).toBeUndefined();
    expect(e.tokens.output).toBeGreaterThan(0);
  });

  it('Google memakai model Gemini dan tabel harga Gemini (T-051)', () => {
    const e = estimateForSettings(input, settingsWith({ provider: 'google' }));
    expect(e.stages[0]?.model).toBe(GEMINI_MODELS.flash);
    expect(e.stages[1]?.model).toBe(GEMINI_MODELS.pro);
    expect(e.usd).toBeDefined();
    expect(e.usd!.expected).toBeGreaterThan(0);
  });

  it('konkurensi dari settings dipakai untuk perkiraan waktu', () => {
    const slow = estimateForSettings({ ...input, sceneCount: 8 }, settingsWith({ maxParallel: 1 }));
    const fast = estimateForSettings({ ...input, sceneCount: 8 }, settingsWith({ maxParallel: 8 }));
    expect(fast.seconds.high).toBeLessThan(slow.seconds.high);
  });

  it('mode CRITIC dari settings ikut memengaruhi estimasi biaya', () => {
    const off = estimateForSettings(input, settingsWith({ criticMode: 'off' }));
    const fast = estimateForSettings(input, settingsWith({ criticMode: 'fast' }));
    const full = estimateForSettings(input, settingsWith({ criticMode: 'full' }));
    expect(off.stages.some((s) => s.stage === 'critic')).toBe(false);
    expect(fast.stages.find((s) => s.stage === 'critic')?.calls).toBe(1);
    expect(full.stages.find((s) => s.stage === 'critic')?.calls).toBe(5);
    expect(off.usd!.expected).toBeLessThan(fast.usd!.expected);
    expect(fast.usd!.expected).toBeLessThan(full.usd!.expected);
  });
});
