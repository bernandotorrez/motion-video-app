import { scaleBand, scaleLinear } from 'd3-scale';
import { arc, pie } from 'd3-shape';

/**
 * Palet kategori bawaan yang ramah buta warna (Okabe–Ito). Dipakai bila data tidak menyebut warna;
 * warna sengaja tidak menjadi satu-satunya pembeda (label dan nilai selalu tersedia).
 */
export const CHART_PALETTE = ['#E69F00', '#56B4E9', '#009E73', '#F0E442', '#0072B2', '#D55E00', '#CC79A7', '#000000'] as const;

export interface Datum {
  label: string;
  value: number;
  color?: string | undefined;
}

export interface BarGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Titik pusat atas batang (untuk label nilai). */
  labelX: number;
  labelY: number;
  datum: Datum;
}

/** Skala nilai "bagus" (batas atas dibulatkan) mulai dari nol untuk batang/progress. */
export function niceMax(values: readonly number[]): number {
  const max = Math.max(0, ...values);
  if (max === 0) return 1;
  return scaleLinear().domain([0, max]).nice().domain()[1]!;
}

/** Batang vertikal dalam kotak w×h; `growth` 0..1 memanjangkan batang dari dasar. */
export function barGeometry(data: readonly Datum[], w: number, h: number, growth: number, labelSpace: number): BarGeometry[] {
  const x = scaleBand<string>().domain(data.map((_, i) => String(i))).range([0, w]).padding(0.25);
  const top = niceMax(data.map((d) => d.value));
  const plotH = h - labelSpace;
  const y = scaleLinear().domain([0, top]).range([0, plotH]);
  return data.map((datum, i) => {
    const barH = y(Math.max(0, datum.value)) * growth;
    const bx = x(String(i)) ?? 0;
    return { x: bx, y: plotH - barH, width: x.bandwidth(), height: barH, labelX: bx + x.bandwidth() / 2, labelY: plotH - barH, datum };
  });
}

export interface LinePoint {
  x: number;
  y: number;
  datum: Datum;
}

export function linePoints(data: readonly Datum[], w: number, h: number, labelSpace: number): LinePoint[] {
  const plotH = h - labelSpace;
  const n = data.length;
  const top = niceMax(data.map((d) => d.value));
  const y = scaleLinear().domain([0, top]).range([plotH, 0]);
  return data.map((datum, i) => ({ x: n === 1 ? w / 2 : (i / (n - 1)) * w, y: y(datum.value), datum }));
}

export interface Slice {
  path: string;
  /** Titik tengah irisan untuk label. */
  labelX: number;
  labelY: number;
  datum: Datum;
  /** Bagian dari total, 0..1. */
  share: number;
}

/** Irisan pie/donut; `growth` 0..1 menyapu sudut dari jam 12 searah jarum jam. */
export function sliceGeometry(data: readonly Datum[], size: number, donut: boolean, growth: number): Slice[] {
  const radius = size / 2;
  const inner = donut ? radius * 0.6 : 0;
  const total = data.reduce((a, d) => a + Math.max(0, d.value), 0) || 1;
  const arcs = pie<Datum>().value((d) => Math.max(0, d.value)).sort(null).startAngle(0).endAngle(Math.PI * 2 * growth)(data as Datum[]);
  const gen = arc<(typeof arcs)[number]>().innerRadius(inner).outerRadius(radius);
  const mid = (inner + radius) / 2;
  return arcs.map((a) => {
    const angle = (a.startAngle + a.endAngle) / 2 - Math.PI / 2;
    return {
      path: gen(a) ?? '',
      labelX: radius + Math.cos(angle) * mid,
      labelY: radius + Math.sin(angle) * mid,
      datum: a.data,
      share: Math.max(0, a.data.value) / total,
    };
  });
}

/** Angka untuk tampilan: pemisah ribuan bahasa Indonesia, desimal hanya bila datanya berdesimal (maks. 2). */
export function formatChartNumber(value: number, reference = value): string {
  const decimals = Math.min(2, (String(reference).split('.')[1] ?? '').length);
  return new Intl.NumberFormat('id-ID', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}

/** Ringkasan teks untuk pembaca layar / transkrip: "Grafik batang: A 10, B 20". */
export function describeChart(type: string, data: readonly Datum[], unit?: string): string {
  const u = unit ? ` ${unit}` : '';
  return `Grafik ${type}: ${data.map((d) => `${d.label} ${formatChartNumber(d.value)}${u}`).join(', ')}`;
}
