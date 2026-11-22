import type { LookOverrideData, SceneData, SceneElementData } from '@gerak/scene-spec';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Composition, type CompositionProps } from '../scene/Composition';
import { CubeError, grayAxisCurves, parseCube, sampleCube } from './cube';
import { hasLook, resolveLook } from './params';

const THEME = { colors: { bg: '#0C2A33', ink: '#F4EBD0', accent: '#FF9A52' }, fonts: { display: 'Baloo 2', body: 'Plus Jakarta Sans' } };
const FULL: LookOverrideData = {
  grain: { amount: 0.5, size: 1.2, animated: true },
  texture: { kind: 'paper', opacity: 0.4 },
  vignette: { strength: 0.6, softness: 0.7 },
  colorGrade: { lift: [0.02, 0.0, 0.04], gamma: [1.1, 1, 0.9], gain: [1.05, 1, 0.95], saturation: 1.2 },
  bloom: { threshold: 0.7, intensity: 1 },
  lightLeak: { position: [200, -300], color: '#FFB347', intensity: 0.5 },
  dustScratches: { density: 0.5 },
  chromatic: { amount: 0.4 },
  depthOfField: { focusDepth: 0.2, strength: 1 },
};

const rect = (id: string, depth: number): SceneElementData =>
  ({ id, type: 'shape', shape: 'rect', name: id, from: 0, depth, transform: { x: 0, y: 0, width: 100, height: 100 }, fill: '#FF0000' }) as SceneElementData;
const scene = (look?: LookOverrideData, elements: SceneElementData[] = []): SceneData =>
  ({ id: 's', storyboardId: 'sb', name: 's', recipe: 'object-spotlight', durationInFrames: 300, durationLocked: false, ambient: [], background: { kind: 'solid', color: '$bg' }, elements, ...(look ? { look } : {}) }) as SceneData;
const doc = (s: SceneData): CompositionProps['doc'] => ({ settings: { aspect: '1:1', width: 1000, height: 1000, fps: 30, themeId: 'flat-2d', seed: 11 }, scenes: [s] });
const render = (s: SceneData, frame: number, over: Partial<CompositionProps> = {}, theme: CompositionProps['theme'] = THEME) => {
  const warnings: string[] = [];
  const html = renderToStaticMarkup(<Composition doc={doc(s)} frame={frame} theme={theme} outputWidth={1000} reportWarning={(m) => warnings.push(m)} {...over} />);
  return { html, warnings };
};

describe('resolveLook', () => {
  it('menggabung look tema dengan penimpaan adegan EFEK PER EFEK (adegan menang)', () => {
    const r = resolveLook({ grain: { amount: 0.2, size: 1, animated: false }, vignette: { strength: 0.5, softness: 0.5 } }, { vignette: { strength: 0.9, softness: 0.2 }, bloom: { threshold: 0.8, intensity: 1 } });
    expect(r.grain?.amount).toBeCloseTo(0.2); // dari tema
    expect(r.vignette).toMatchObject({ strength: 0.9, softness: 0.2 }); // adegan menimpa
    expect(r.bloom).toMatchObject({ threshold: 0.8, intensity: 1 });
  });

  it('tanpa look → kosong; hasLook; texture "none" = mati', () => {
    expect(resolveLook(undefined, undefined)).toEqual({});
    expect(hasLook({})).toBe(false);
    expect(hasLook(resolveLook(FULL, undefined))).toBe(true);
    expect(resolveLook({ texture: { kind: 'none', opacity: 1 } }, undefined).texture).toBeUndefined();
  });

  it('intensitas global menskalakan kekuatan efek dan menarik grading ke netral', () => {
    const half = resolveLook(FULL, undefined, 0.5);
    expect(half.grain?.amount).toBeCloseTo(0.25);
    expect(half.vignette?.strength).toBeCloseTo(0.3);
    expect(half.bloom?.intensity).toBeCloseTo(0.5);
    expect(half.colorGrade?.saturation).toBeCloseTo(1.1);
    expect(half.colorGrade?.lift[0]).toBeCloseTo(0.01);
    expect(half.colorGrade?.gamma[0]).toBeCloseTo(1.05);
    const zero = resolveLook(FULL, undefined, 0);
    expect(zero.grain?.amount).toBe(0);
    expect(zero.colorGrade).toMatchObject({ saturation: 1, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1] });
  });

  it('kualitas: light mematikan bloom, chromatic, dan DoF; off mematikan semuanya; nilai dijepit', () => {
    const light = resolveLook(FULL, undefined, 1, 'light');
    expect(light.bloom).toBeUndefined();
    expect(light.chromatic).toBeUndefined();
    expect(light.depthOfField).toBeUndefined();
    expect(light.grain).toBeDefined();
    expect(resolveLook(FULL, undefined, 1, 'off')).toEqual({});
    const wild = resolveLook({ grain: { amount: 9, size: 99, animated: true }, bloom: { threshold: 5, intensity: 99 } }, undefined);
    expect(wild.grain).toMatchObject({ amount: 1, size: 10 });
    expect(wild.bloom).toMatchObject({ threshold: 1, intensity: 3 });
  });
});

const IDENTITY_CUBE = (n: number) => {
  const rows: string[] = [`LUT_3D_SIZE ${n}`];
  for (let b = 0; b < n; b += 1) for (let g = 0; g < n; g += 1) for (let r = 0; r < n; r += 1) rows.push(`${r / (n - 1)} ${g / (n - 1)} ${b / (n - 1)}`);
  return rows.join('\n');
};
/** LUT hangat: merah ×1,1, biru ×0,85. */
const WARM_CUBE = (n: number) => {
  const rows: string[] = ['TITLE "hangat"', `LUT_3D_SIZE ${n}`, '# komentar'];
  for (let b = 0; b < n; b += 1) for (let g = 0; g < n; g += 1) for (let r = 0; r < n; r += 1) rows.push(`${Math.min(1, (r / (n - 1)) * 1.1)} ${g / (n - 1)} ${(b / (n - 1)) * 0.85}`);
  return rows.join('\n');
};

describe('parseCube (.cube 17³)', () => {
  it('membaca ukuran, domain, dan data; LUT identitas menghasilkan kurva identitas', () => {
    const cube = parseCube(IDENTITY_CUBE(17));
    expect(cube.size).toBe(17);
    expect(cube.data).toHaveLength(17 ** 3 * 3);
    const curves = grayAxisCurves(cube, 5);
    expect(curves.r).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(curves.g).toEqual(curves.r);
    expect(curves.b).toEqual(curves.r);
  });

  it('LUT hangat: kurva merah di atas hijau di atas biru pada pertengahan', () => {
    const c = grayAxisCurves(parseCube(WARM_CUBE(17)), 9);
    expect(c.r[4]!).toBeGreaterThan(c.g[4]!);
    expect(c.g[4]!).toBeGreaterThan(c.b[4]!);
    expect(c.b[8]).toBeCloseTo(0.85, 3);
  });

  it('interpolasi trilinear di antara titik grid dan DOMAIN dihormati', () => {
    const cube = parseCube(WARM_CUBE(5));
    const [r, g, b] = sampleCube(cube, 0.3, 0.6, 0.9);
    expect(r).toBeCloseTo(0.33, 3);
    expect(g).toBeCloseTo(0.6, 3);
    expect(b).toBeCloseTo(0.765, 3);
    const dom = parseCube(`DOMAIN_MIN 0 0 0\nDOMAIN_MAX 2 2 2\n${IDENTITY_CUBE(2)}`);
    expect(sampleCube(dom, 1, 1, 1)).toEqual([0.5, 0.5, 0.5].map((v) => expect.closeTo(v, 6)));
  });

  it.each([
    ['tanpa ukuran', '0 0 0\n1 1 1'],
    ['jumlah entri salah', 'LUT_3D_SIZE 2\n0 0 0\n1 1 1'],
    ['LUT 1D', 'LUT_1D_SIZE 4\n0 0 0'],
    ['baris rusak', 'LUT_3D_SIZE 2\nabc def ghi'],
    ['ukuran tak wajar', 'LUT_3D_SIZE 999'],
    ['domain terbalik', `DOMAIN_MIN 1 1 1\nDOMAIN_MAX 0 0 0\n${IDENTITY_CUBE(2)}`],
  ])('menolak %s dengan CubeError', (_n, text) => {
    expect(() => parseCube(text)).toThrow(CubeError);
  });
});

describe('Composition + look', () => {
  it('tanpa look: tidak ada filter maupun overlay look', () => {
    const { html } = render(scene(), 10);
    expect(html).not.toContain('data-gk-look');
    expect(html).not.toContain('filter:url(#gk-look');
    expect(html).toContain('data-gk-content');
  });

  it('look penuh: semua overlay hadir dengan urutan tekstur → kebocoran → debu → grain → vignette (di atas konten)', () => {
    const { html } = render(scene(FULL, [rect('a', 0.5)]), 10);
    const at = (n: string) => html.indexOf(n);
    const order = ['texture-paper', 'lightLeak', '"dust"', '"grain"', '"vignette"'].map((n) => at(`data-gk-look=${n.startsWith('"') ? n : `"${n}"`}`));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
    expect(at('data-gk-content')).toBeLessThan(order[0]!);
    expect(html).toContain('filter:url(#gk-look-c)');
  });

  it('look bawaan tema dipakai, dan look adegan menimpanya; intensitas global bekerja', () => {
    const themed = { ...THEME, look: { vignette: { strength: 0.8, softness: 0.5 } } };
    expect(render(scene(), 10, {}, themed).html).toContain('data-gk-look="vignette"');
    expect(render(scene({ vignette: { strength: 0, softness: 0.5 } }), 10, {}, themed).html).not.toContain('data-gk-look="vignette"');
    const half = render(scene(FULL), 10, { lookIntensity: 0.5 }).html;
    expect(half).toMatch(/data-gk-look="vignette"[^>]*opacity:0\.3/);
    expect(render(scene(FULL), 10, { lookIntensity: 0 }).html).not.toContain('data-gk-look="vignette"');
  });

  it('AC: preview dan render IDENTIK (look dihitung dari DOM yang sama) dan deterministik', () => {
    const s = scene(FULL, [rect('a', 0.2), rect('b', 0.8)]);
    for (const f of [0, 17, 90, 250]) {
      const preview = render(s, f, { mode: 'preview' }).html;
      const rendered = render(s, f, { mode: 'render' }).html;
      expect(rendered).toBe(preview);
      expect(render(s, f, { mode: 'render' }).html).toBe(rendered);
    }
  });

  it('grain beranimasi: seed = nomor frame (berganti tiap frame); statis memakai seed proyek yang tetap', () => {
    const anim = (f: number) => /feTurbulence[^>]*seed="(\d+)"[^>]*stitchTiles/.exec(render(scene({ grain: { amount: 0.5, size: 1, animated: true } }), f).html)?.[1];
    expect(anim(10)).toBe('11');
    expect(anim(11)).toBe('12');
    expect(anim(10)).toBe(anim(10));
    const still = (f: number) => /feTurbulence[^>]*seed="(\d+)"[^>]*stitchTiles/.exec(render(scene({ grain: { amount: 0.5, size: 1, animated: false } }), f).html)?.[1];
    expect(still(10)).toBe(still(200));
  });

  it('colorGrade: lift/gamma/gain per kanal → feComponentTransfer gamma, saturasi → feColorMatrix', () => {
    const { html } = render(scene({ colorGrade: FULL.colorGrade! }), 5);
    expect(html).toContain('<feFuncR type="gamma" amplitude="1.05" exponent="0.9091" offset="0.02"');
    expect(html).toContain('<feFuncB type="gamma" amplitude="0.95" exponent="1.1111" offset="0.04"');
    expect(html).toContain('<feColorMatrix in="p0" type="saturate" values="1.2"');
  });

  it('colorGrade netral tidak membuat filter; LUT memasang tabel kurva per kanal', () => {
    expect(render(scene({ colorGrade: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1 } }), 5).html).not.toContain('gk-look-c');
    const lut = render(scene({ colorGrade: { lut: 'hangat' } }), 5, { lutSource: (n) => (n === 'hangat' ? WARM_CUBE(17) : undefined) });
    expect(lut.warnings).toEqual([]);
    expect(lut.html).toContain('<feFuncR type="table" tableValues="0 ');
    expect(lut.html).toMatch(/feFuncB type="table" tableValues="[^"]* 0\.85"/);
  });

  it('LUT hilang/rusak → peringatan, render tetap jalan tanpa kurva', () => {
    const missing = render(scene({ colorGrade: { lut: 'tidak-ada' } }), 5);
    expect(missing.warnings.join(' ')).toContain('"tidak-ada" tidak ditemukan');
    const bad = render(scene({ colorGrade: { lut: 'rusak' } }), 5, { lutSource: () => 'bukan cube' });
    expect(bad.warnings.join(' ')).toContain('tidak valid');
    expect(bad.html).not.toContain('type="table"');
  });

  it('bloom: ambang → blur → penguat → screen; skala dengan ukuran kanvas', () => {
    const { html } = render(scene({ bloom: { threshold: 0.75, intensity: 1.5 } }), 5);
    expect(html).toContain('slope="4" intercept="-3"');
    expect(html).toContain('<feGaussianBlur in="p0" stdDeviation="14"');
    expect(html).toContain('slope="1.5"');
    expect(html).toMatch(/<feBlend in="SourceGraphic"[^>]*in2="p2" mode="screen"/);
    const small = renderToStaticMarkup(<Composition doc={doc(scene({ bloom: { threshold: 0.75, intensity: 1 } }))} frame={5} theme={THEME} outputWidth={500} />);
    expect(small).toContain('stdDeviation="7"');
  });

  it('chromatic: kanal merah dan biru bergeser berlawanan, hijau tetap, digabung dengan screen', () => {
    const { html } = render(scene({ chromatic: { amount: 0.5 } }), 5);
    expect(html).toContain('<feOffset in="p0" dx="3"');
    expect(html).toContain('dx="-3"');
    expect((html.match(/mode="screen"/g) ?? []).length).toBe(2);
  });

  it('urutan filter: grade → bloom → chromatic dalam satu rantai', () => {
    const { html } = render(scene({ colorGrade: FULL.colorGrade!, bloom: FULL.bloom!, chromatic: FULL.chromatic! }), 5);
    const i = (needle: string) => html.indexOf(needle);
    expect(i('type="gamma"')).toBeLessThan(i('<feGaussianBlur'));
    expect(i('<feGaussianBlur')).toBeLessThan(i('<feOffset'));
  });

  it('vignette: gradien radial, kekuatan sebagai opasitas, warna dan kelembutan menggeser titik awal', () => {
    const soft = render(scene({ vignette: { strength: 0.6, softness: 1, color: '#102030' } }), 5).html;
    expect(soft).toContain('radial-gradient(ellipse at center, #10203000 35%, #102030 118%)');
    expect(soft).toContain('opacity:0.6');
    expect(render(scene({ vignette: { strength: 0.6, softness: 0 } }), 5).html).toContain('#00000000 80%');
  });

  it('lightLeak: posisi dalam unit kanvas + melayang pelan; intensitas "bernapas" dengan laju aman', () => {
    const at = (f: number) => /radial-gradient\(circle [\d.]+px at (-?[\d.]+)px (-?[\d.]+)px/.exec(render(scene({ lightLeak: FULL.lightLeak! }), f).html)!;
    const a = at(0);
    expect(Number(a[1])).toBeCloseTo(700, 0); // 500 + 200
    expect(Number(a[2])).toBeCloseTo(220, 0); // 500 − 300 + 2% × 1000
    expect(at(120)[1]).not.toBe(a[1]);
    let worst = 0;
    let prev = 0;
    for (let f = 0; f < 300; f += 1) {
      const o = Number(/data-gk-look="lightLeak"[^>]*opacity:([\d.]+)/.exec(render(scene({ lightLeak: FULL.lightLeak! }), f).html)?.[1]);
      if (f > 0) worst = Math.max(worst, Math.abs(o - prev));
      prev = o;
    }
    expect(worst).toBeLessThan(0.01);
  });

  it('debu & goresan: berganti tiap 3 frame, jumlah mengikuti density, deterministik', () => {
    const dust = (f: number, density = 0.5) => /data-gk-look="dust".*?<\/svg>/.exec(render(scene({ dustScratches: { density } }), f).html)?.[0] ?? '';
    expect(dust(3)).toBe(dust(5)); // slot yang sama
    expect(dust(3)).not.toBe(dust(6)); // slot berikutnya
    expect((dust(3, 1).match(/<circle/g) ?? []).length).toBe(40);
    expect((dust(3, 1).match(/<line/g) ?? []).length).toBe(5);
    expect(dust(3, 0.1).match(/<circle/g)?.length).toBeLessThan(10);
  });

  it('tekstur: 4 jenis memakai turbulensi berbeda; opacity dari look; seed tetap dari proyek', () => {
    const tex = (kind: 'paper' | 'parchment' | 'canvas' | 'concrete') => render(scene({ texture: { kind, opacity: 0.5 } }), 5).html;
    expect(tex('paper')).toContain('baseFrequency="0.045"');
    expect(tex('parchment')).toContain('url(#gk-burn)');
    expect(tex('canvas')).toContain('url(#gk-weave)');
    expect(tex('concrete')).toContain('baseFrequency="0.02"');
    expect(tex('paper')).toContain('mix-blend-mode:multiply');
    expect(tex('paper')).toContain('opacity:0.5');
    expect(tex('paper')).toBe(render(scene({ texture: { kind: 'paper', opacity: 0.5 } }), 99).html); // tidak beranimasi
  });

  it('kualitas Hemat (light): tanpa bloom, chromatic, dan blur DoF; efek lain tetap; off = tanpa look', () => {
    const s = scene(FULL, [rect('jauh', 0.9)]);
    const full = render(s, 5).html;
    expect(full).toContain('feGaussianBlur');
    expect(full).toMatch(/data-gk-dof/);
    const light = render(s, 5, { lookQuality: 'light' }).html;
    expect(light).not.toContain('feGaussianBlur');
    expect(light).not.toContain('feOffset');
    expect(light).not.toContain('data-gk-dof');
    expect(light).toContain('data-gk-look="grain"');
    expect(light).toContain('type="gamma"');
    const off = render(s, 5, { lookQuality: 'off' }).html;
    expect(off).not.toContain('data-gk-look');
    expect(off).not.toContain('gk-look-c');
  });

  it('DoF dari look bawaan tema berlaku bila adegan tidak menimpanya', () => {
    const themed = { ...THEME, look: { depthOfField: { focusDepth: 0, strength: 1 } } };
    expect(render(scene(undefined, [rect('jauh', 1)]), 5, {}, themed).html).toMatch(/data-gk-layer="jauh"[^>]*data-gk-dof="1"/);
  });

  it('semua efek aktif tanpa NaN/Infinity di berbagai frame', () => {
    for (let f = 0; f < 300; f += 41) expect(render(scene(FULL, [rect('a', 0.3)]), f).html).not.toMatch(/NaN|Infinity/);
  });
});
