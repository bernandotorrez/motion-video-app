import type { SceneElementData } from '@gerak/scene-spec';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ElementView } from '../elements/ElementView';
import { createStageContext, StageProvider } from '../stage/context';
import { barGeometry, CHART_PALETTE, describeChart, formatChartNumber, linePoints, niceMax, sliceGeometry } from './chart';

const THEME = { colors: { ink: '#0C2A33', accent: '#FF9A52' }, fonts: { body: 'Jakarta' } };
const stage = createStageContext({ width: 1000, height: 1000, fps: 30, seed: 1, theme: THEME });
const DATA = [{ label: 'A', value: 10 }, { label: 'B', value: 20 }, { label: 'C', value: 40 }];

const chart = (extra: Record<string, unknown> = {}): SceneElementData =>
  ({ id: 'ch', type: 'chart', name: 'Grafik', from: 0, transform: { x: 0, y: 0, width: 400, height: 300 }, chartType: 'bar', data: DATA, ...extra }) as unknown as SceneElementData;
const html = (el: SceneElementData, frame: number) =>
  renderToStaticMarkup(<StageProvider value={stage}><ElementView el={el} frame={frame} sceneDuration={120} /></StageProvider>);

describe('perhitungan grafik', () => {
  it('niceMax membulatkan batas atas; nol/negatif aman', () => {
    expect(niceMax([3, 7, 12])).toBe(12);
    expect(niceMax([13])).toBe(13);
    expect(niceMax([42])).toBeGreaterThanOrEqual(42);
    expect(niceMax([0])).toBe(1);
    expect(niceMax([])).toBe(1);
  });

  it('batang: tinggi proporsional terhadap nilai, tumbuh dari dasar, dan lebar sama', () => {
    const bars = barGeometry(DATA, 300, 200, 1, 40);
    expect(bars).toHaveLength(3);
    expect(bars[0]!.height / bars[2]!.height).toBeCloseTo(10 / 40, 5);
    expect(bars[1]!.height / bars[2]!.height).toBeCloseTo(0.5, 5);
    expect(new Set(bars.map((b) => b.width)).size).toBe(1);
    for (const b of bars) expect(b.y + b.height).toBeCloseTo(160, 5); // dasar = tinggi − ruang label
    expect(barGeometry(DATA, 300, 200, 0, 40).every((b) => b.height === 0)).toBe(true);
    expect(barGeometry(DATA, 300, 200, 0.5, 40)[2]!.height).toBeCloseTo(bars[2]!.height / 2, 5);
  });

  it('garis: titik tersebar merata dan nilai lebih tinggi berada lebih atas', () => {
    const pts = linePoints(DATA, 300, 200, 40);
    expect(pts.map((p) => p.x)).toEqual([0, 150, 300]);
    expect(pts[2]!.y).toBeLessThan(pts[0]!.y);
    expect(linePoints([DATA[0]!], 300, 200, 40)[0]!.x).toBe(150);
  });

  it('irisan pie: bagian dari total, jumlah sudut mengikuti growth', () => {
    const slices = sliceGeometry(DATA, 200, false, 1);
    expect(slices.map((s) => Math.round(s.share * 1000) / 1000)).toEqual([0.143, 0.286, 0.571]);
    expect(slices.every((s) => s.path.startsWith('M'))).toBe(true);
    const half = sliceGeometry(DATA, 200, false, 0.5);
    expect(half[2]!.path).not.toBe(slices[2]!.path);
  });

  it('format angka mengikuti bahasa Indonesia dan desimal data', () => {
    expect(formatChartNumber(1234567)).toBe('1.234.567');
    expect(formatChartNumber(12.5)).toBe('12,5');
    expect(formatChartNumber(3.14159, 3.14)).toBe('3,14');
    expect(formatChartNumber(50, 100)).toBe('50');
  });

  it('describeChart merangkum data untuk pembaca layar', () => {
    expect(describeChart('bar', DATA, 'juta')).toBe('Grafik bar: A 10 juta, B 20 juta, C 40 juta');
  });

  it('palet bawaan berisi 8 warna Okabe–Ito yang berbeda', () => {
    expect(new Set(CHART_PALETTE).size).toBe(8);
  });
});

describe('ChartView', () => {
  it('batang tumbuh seiring frame (frame 0 tinggi nol, akhir tinggi penuh) dan berhenti', () => {
    const heights = (frame: number) => [...html(chart(), frame).matchAll(/<rect[^>]*height="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(heights(0).every((h) => h === 0)).toBe(true);
    const mid = heights(15);
    const end = heights(30);
    expect(mid[2]!).toBeGreaterThan(0);
    expect(mid[2]!).toBeLessThan(end[2]!);
    expect(heights(60)).toEqual(end);
  });

  it('durasi tumbuh mengikuti enter.duration', () => {
    const fast = chart({ enter: { preset: 'none', duration: 10 } });
    const slow = chart({ enter: { preset: 'none', duration: 60 } });
    const h = (el: SceneElementData) => Number(html(el, 10).match(/<rect[^>]*height="([\d.]+)"/)?.[1]);
    expect(h(fast)).toBeGreaterThan(h(slow));
  });

  it('label sumbu dan nilai (showValues) tampil dengan satuan', () => {
    const out = html(chart({ showValues: true, unit: '%' }), 60);
    expect(out).toContain('>A<');
    expect(out).toContain('>40%<');
    expect(html(chart({ showValues: false }), 60)).not.toContain('>40<');
  });

  it('warna: dari data (token tema ikut diresolusi), selain itu palet Okabe–Ito berurutan', () => {
    const out = html(chart({ data: [{ label: 'A', value: 1, color: '$accent' }, { label: 'B', value: 2 }, { label: 'C', value: 3 }] }), 60);
    expect(out).toContain('fill="#FF9A52"');
    expect(out).toContain(`fill="${CHART_PALETTE[1]}"`);
    expect(out).toContain(`fill="${CHART_PALETTE[2]}"`);
  });

  it('memiliki label aksesibel otomatis, atau a11yLabel bila diberikan', () => {
    expect(html(chart(), 60)).toContain('role="img"');
    expect(html(chart(), 60)).toContain('aria-label="Grafik bar: A 10, B 20, C 40"');
    expect(html(chart({ a11yLabel: 'Penjualan naik' }), 60)).toContain('aria-label="Penjualan naik"');
  });

  it('garis: dasharray mengungkap garis seiring growth; titik muncul berurutan', () => {
    const out0 = html(chart({ chartType: 'line' }), 0);
    const outEnd = html(chart({ chartType: 'line' }), 30);
    expect(out0).toContain('stroke-dashoffset="1"');
    expect(outEnd).toContain('stroke-dashoffset="0"');
    expect(out0).toContain('opacity="0"'); // titik belum muncul
  });

  it('donut/pie: jumlah irisan = jumlah data; persen tampil setelah tumbuh penuh', () => {
    const donut = html(chart({ chartType: 'donut', showValues: true }), 60);
    expect(donut.match(/<path/g)).toHaveLength(3);
    expect(donut).toContain('>57%<');
    expect(html(chart({ chartType: 'donut', showValues: true }), 5)).not.toContain('%<');
  });

  it('counter: angka naik sampai target dengan format ID; keyframe value menimpa dengan angka absolut', () => {
    const counter = chart({ chartType: 'counter', data: [{ label: 'Kunjungan', value: 1234567 }], unit: ' orang' });
    expect(html(counter, 0)).toContain('>0 orang<');
    expect(html(counter, 60)).toContain('>1.234.567 orang<');
    const keyed = chart({ chartType: 'counter', data: [{ label: 'x', value: 100 }], keyframes: { value: [{ frame: 0, value: 42 }] } });
    expect(html(keyed, 10)).toContain('>42<');
  });

  it('progress: isi proporsional terhadap persen', () => {
    const p = chart({ chartType: 'progress', data: [{ label: 'x', value: 50 }], showValues: true });
    expect(html(p, 60)).toContain('>50%<');
    expect(html(chart({ chartType: 'progress', data: [{ label: 'x', value: 250 }], showValues: true }), 60)).toContain('>100%<'); // dijepit
  });

  it('deterministik', () => {
    expect(html(chart(), 17)).toBe(html(chart(), 17));
  });
});

describe('regresi dari uji visual', () => {
  it('donut: busur digeser ke pusat kotak (d3 menggambar di sekitar 0,0), sama dengan titik label', () => {
    const out = html(chart({ chartType: 'donut' }), 60);
    expect(out).toContain('<g transform="translate(150 150)"><path');
  });

  it('counter: angka panjang dikecilkan agar muat di lebar elemen dan ukurannya tetap selama menghitung', () => {
    const big = chart({ chartType: 'counter', data: [{ label: 'x', value: 1250000 }], unit: ' orang' });
    const size = (frame: number) => Number(html(big, frame).match(/font-size:([\d.]+)px/)?.[1]);
    expect(size(60) * 0.62 * '1.250.000 orang'.length).toBeLessThanOrEqual(400);
    expect(size(5)).toBe(size(60));
    const short = chart({ chartType: 'counter', data: [{ label: 'x', value: 5 }] });
    expect(Number(html(short, 60).match(/font-size:([\d.]+)px/)?.[1])).toBeGreaterThan(size(60));
  });
});
