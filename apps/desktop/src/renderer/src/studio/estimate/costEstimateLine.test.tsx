import type { CostEstimateDataType } from '@gerak/ipc-contract';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '../../i18n';
import { formatRupiah, minutesLabel } from '../../i18n/format';
import { CostEstimateLine } from './CostEstimateLine';

const estimate: CostEstimateDataType = {
  approximate: true,
  priceUpdated: '2026-11-22',
  sceneCount: 5,
  stages: [],
  tokens: { input: 1000, output: 12_000, cached: 40_000 },
  usd: { low: 0.05, expected: 0.07, high: 0.13 },
  idr: { low: 900, expected: 1234, high: 2100 },
  seconds: { low: 70, high: 140 },
};

async function html(locale: 'id' | 'en', state: Parameters<typeof CostEstimateLine>[0]['state']) {
  const i18n = await createI18n(locale);
  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <CostEstimateLine state={state} />
    </I18nextProvider>,
  );
}

describe('formatRupiah & minutesLabel', () => {
  it('rupiah dibulatkan Rp 100, titik ribuan, tidak pernah "Rp 0"', () => {
    expect(formatRupiah(1234)).toBe('Rp 1.200');
    expect(formatRupiah(12_345_678)).toBe('Rp 12.345.700');
    expect(formatRupiah(0)).toBe('< Rp 100');
    expect(formatRupiah(Number.NaN)).toBe('—');
  });
  it('menit: di bawah semenit, tunggal, atau kisaran', () => {
    expect(minutesLabel({ low: 10, high: 50 })).toEqual({ kind: 'under' });
    expect(minutesLabel({ low: 60, high: 60 })).toEqual({ kind: 'single', n: 1 });
    expect(minutesLabel({ low: 60, high: 70 })).toEqual({ kind: 'range', low: 1, high: 2 });
    expect(minutesLabel({ low: 70, high: 200 })).toEqual({ kind: 'range', low: 1, high: 4 });
    expect(minutesLabel({ low: Number.NaN, high: Number.NaN })).toEqual({ kind: 'under' });
  });
});

describe('CostEstimateLine', () => {
  it('ID: perkiraan biaya, kisaran, dan tanggal harga', async () => {
    const out = await html('id', { status: 'ready', estimate });
    expect(out).toContain('Perkiraan: ±Rp 1.200 token AI · ±1–3 menit');
    expect(out).toContain('kisaran Rp 900–Rp 2.100');
    expect(out).toMatch(/Harga per .*2026/);
    expect(out).toContain('data-gk-estimate="ready"');
  });

  it('EN: teks Inggris, mata uang tetap rupiah', async () => {
    const out = await html('en', { status: 'ready', estimate });
    expect(out).toContain('Estimate: ±Rp 1.200 in AI tokens · ±1–3 min');
  });

  it('harga model tidak diketahui: tidak ada angka rupiah', async () => {
    const noPrice: CostEstimateDataType = { approximate: true, priceUpdated: estimate.priceUpdated, sceneCount: 5, stages: [], tokens: estimate.tokens, seconds: estimate.seconds };
    const out = await html('id', { status: 'ready', estimate: noPrice });
    expect(out).toContain('harga model ini belum diketahui');
    expect(out).not.toContain('Rp');
  });

  it('memuat tanpa data lama → pesan memuat; galat tanpa data → pesan galat; data lama tetap tampil saat memuat ulang', async () => {
    expect(await html('id', { status: 'loading' })).toContain('Menghitung perkiraan');
    expect(await html('id', { status: 'error' })).toContain('Perkiraan biaya belum tersedia');
    const stale = await html('id', { status: 'loading', estimate });
    expect(stale).toContain('±Rp 1.200');
    expect(stale).toContain('aria-busy="true"');
  });
});
