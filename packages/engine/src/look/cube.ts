/**
 * Parser LUT 3D `.cube` (format Adobe/Resolve; 17³ cukup untuk look). Mengembalikan grid dan "kurva sumbu abu-abu":
 * tiga tabel 1D (R,G,B) hasil sampel LUT sepanjang diagonal netral, dipakai `feComponentTransfer` di jalur DOM.
 * (Pemetaan 3D penuh — pencampuran antar kanal — membutuhkan pass WebGL; lihat catatan T-146.)
 */
export interface Cube3D {
  size: number;
  /** Panjang size³ × 3, urutan R tercepat (spesifikasi .cube), nilai 0..1. */
  data: Float32Array;
  domainMin: readonly [number, number, number];
  domainMax: readonly [number, number, number];
}

export class CubeError extends Error {}

export function parseCube(text: string): Cube3D {
  let size = 0;
  let domainMin: [number, number, number] = [0, 0, 0];
  let domainMax: [number, number, number] = [1, 1, 1];
  const rows: number[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const [key, ...rest] = line.split(/\s+/);
    switch (key) {
      case 'TITLE':
      case 'LUT_1D_SIZE':
        if (key === 'LUT_1D_SIZE') throw new CubeError('LUT 1D tidak didukung (butuh LUT_3D_SIZE)');
        break;
      case 'LUT_3D_SIZE':
        size = Number(rest[0]);
        break;
      case 'DOMAIN_MIN':
        domainMin = [Number(rest[0]), Number(rest[1]), Number(rest[2])];
        break;
      case 'DOMAIN_MAX':
        domainMax = [Number(rest[0]), Number(rest[1]), Number(rest[2])];
        break;
      default: {
        const nums = [key, ...rest].map(Number);
        if (nums.length !== 3 || nums.some((n) => !Number.isFinite(n))) throw new CubeError(`Baris LUT tidak valid: "${line.slice(0, 40)}"`);
        rows.push(...nums);
      }
    }
  }
  if (!Number.isInteger(size) || size < 2 || size > 65) throw new CubeError('LUT_3D_SIZE harus bilangan bulat 2..65');
  if (rows.length !== size ** 3 * 3) throw new CubeError(`Jumlah entri LUT ${rows.length / 3} ≠ ${size}³`);
  if (domainMin.concat(domainMax).some((n) => !Number.isFinite(n)) || domainMin.some((v, i) => v >= domainMax[i]!)) throw new CubeError('DOMAIN_MIN/MAX tidak valid');
  return { size, data: Float32Array.from(rows), domainMin, domainMax };
}

/** Sampel LUT pada (r,g,b) 0..1 dengan interpolasi trilinear. */
export function sampleCube(cube: Cube3D, r: number, g: number, b: number): [number, number, number] {
  const n = cube.size;
  // Masukan dinormalkan oleh DOMAIN_MIN/MAX (bawaan 0..1), lalu dipetakan ke indeks grid.
  const pos = (v: number, c: number) => Math.min(1, Math.max(0, (v - cube.domainMin[c]!) / (cube.domainMax[c]! - cube.domainMin[c]!))) * (n - 1);
  const [x, y, z] = [pos(r, 0), pos(g, 1), pos(b, 2)];
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const z0 = Math.floor(z);
  const x1 = Math.min(n - 1, x0 + 1);
  const y1 = Math.min(n - 1, y0 + 1);
  const z1 = Math.min(n - 1, z0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const fz = z - z0;
  const at = (xi: number, yi: number, zi: number, c: number) => cube.data[((zi * n + yi) * n + xi) * 3 + c]!;
  const out: [number, number, number] = [0, 0, 0];
  for (let c = 0; c < 3; c += 1) {
    const c00 = at(x0, y0, z0, c) * (1 - fx) + at(x1, y0, z0, c) * fx;
    const c10 = at(x0, y1, z0, c) * (1 - fx) + at(x1, y1, z0, c) * fx;
    const c01 = at(x0, y0, z1, c) * (1 - fx) + at(x1, y0, z1, c) * fx;
    const c11 = at(x0, y1, z1, c) * (1 - fx) + at(x1, y1, z1, c) * fx;
    out[c] = (c00 * (1 - fy) + c10 * fy) * (1 - fz) + (c01 * (1 - fy) + c11 * fy) * fz;
  }
  return out;
}

/** Tiga kurva 1D (`points` titik, 0..1) dari diagonal netral LUT: untuk `feComponentTransfer type="table"`. */
export function grayAxisCurves(cube: Cube3D, points = 17): { r: number[]; g: number[]; b: number[] } {
  const curves = { r: [] as number[], g: [] as number[], b: [] as number[] };
  const round = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1e4) / 1e4;
  for (let i = 0; i < points; i += 1) {
    const v = i / (points - 1);
    const [r, g, b] = sampleCube(cube, v, v, v);
    curves.r.push(round(r));
    curves.g.push(round(g));
    curves.b.push(round(b));
  }
  return curves;
}
