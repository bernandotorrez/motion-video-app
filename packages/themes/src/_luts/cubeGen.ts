/**
 * Generator LUT 3D 17×17×17 (.cube format Adobe/Resolve, urutan R tercepat: R lalu G lalu B).
 * Menghasilkan kurva tone artistik yang konsisten per tema Alpha tanpa dependensi eksternal.
 */
const SIZE = 17;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const fmt = (v: number) => clamp01(v).toFixed(4);

export interface LutGradeParams {
  title: string;
  /** Kurva S halus (0 = linear, 0.2 = filmik). */
  contrast: number;
  /** Pergeseran bayangan RGB. */
  shadowTint: readonly [number, number, number];
  /** Pergeseran highlight RGB. */
  highlightTint: readonly [number, number, number];
  /** Penyesuaian gamma (>1 lebih terang, <1 lebih padat). */
  gamma: number;
  /** Faktor saturasi (1 = netral). */
  saturation: number;
}

export function buildCubeText(p: LutGradeParams): string {
  const lines: string[] = [
    `TITLE "${p.title}"`,
    `LUT_3D_SIZE ${SIZE}`,
    'DOMAIN_MIN 0.0 0.0 0.0',
    'DOMAIN_MAX 1.0 1.0 1.0',
  ];
  const scurve = (x: number) => {
    const smooth = x * x * (3 - 2 * x);
    return x * (1 - p.contrast) + smooth * p.contrast;
  };
  for (let b = 0; b < SIZE; b += 1) {
    const bf = b / (SIZE - 1);
    for (let g = 0; g < SIZE; g += 1) {
      const gf = g / (SIZE - 1);
      for (let r = 0; r < SIZE; r += 1) {
        const rf = r / (SIZE - 1);
        const luma = 0.2126 * rf + 0.7152 * gf + 0.0722 * bf;
        const map = (ch: number, idx: 0 | 1 | 2) => {
          const sat = luma + (ch - luma) * p.saturation;
          const curved = Math.pow(clamp01(scurve(sat)), 1 / p.gamma);
          const shadowW = 1 - luma;
          const hiW = luma;
          return clamp01(curved + p.shadowTint[idx]! * shadowW + p.highlightTint[idx]! * hiW);
        };
        lines.push(`${fmt(map(rf, 0))} ${fmt(map(gf, 1))} ${fmt(map(bf, 2))}`);
      }
    }
  }
  return `${lines.join('\n')}\n`;
}

export const ALPHA_LUTS: Readonly<Record<string, { description: string; tags: { id: string[]; en: string[] }; cube: string }>> = {
  'cinematic-warm': {
    description: 'LUT sinematik teal-navy pada bayangan & emas hangat pada sorotan',
    tags: { id: ['lut', 'sinematik', 'hangat', 'emas'], en: ['lut', 'cinematic', 'warm', 'gold'] },
    cube: buildCubeText({
      title: 'Gerak Cinematic Warm',
      contrast: 0.24,
      shadowTint: [-0.025, 0.004, 0.035],
      highlightTint: [0.035, 0.015, -0.028],
      gamma: 0.96,
      saturation: 1.08,
    }),
  },
  'kawaii-pastel': {
    description: 'LUT kawaii lembut: bayangan terangkat pastel & putih krem hangat',
    tags: { id: ['lut', 'kawaii', 'pastel', 'lembut'], en: ['lut', 'kawaii', 'pastel', 'soft'] },
    cube: buildCubeText({
      title: 'Gerak Kawaii Pastel',
      contrast: -0.06,
      shadowTint: [0.04, 0.03, 0.045],
      highlightTint: [0.02, 0.012, -0.008],
      gamma: 1.07,
      saturation: 0.94,
    }),
  },
  'kids-sunny': {
    description: 'LUT kartun anak cerah: kontras ramah & warna primer hidup',
    tags: { id: ['lut', 'anak', 'cerah', 'kartun'], en: ['lut', 'kids', 'sunny', 'vibrant'] },
    cube: buildCubeText({
      title: 'Gerak Kids Sunny',
      contrast: 0.1,
      shadowTint: [0.015, 0.012, 0.02],
      highlightTint: [0.02, 0.022, -0.005],
      gamma: 1.04,
      saturation: 1.15,
    }),
  },
};
