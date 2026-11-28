import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SceneData, SceneElementData } from '@gerak/scene-spec';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Composition, type CompositionProps } from '../scene/Composition';
import { SHIP_SVG } from './__fixtures__/ship';
import { DEFAULT_LIGHTING, LIGHT_COLORS, lightingOf, rimOffset } from './lighting';
import { applyDrawOn, applyPartPoses, drawOnProgress, findParts, fitRootSvg, paletteStyle, patchTags, rootViewBox } from './markup';
import { BLINK_SECONDS, FLICKER_MAX_HZ, partPose, PART_PRESETS } from './partMotion';

const THEME_A = { colors: { bg: '#0C2A33', primary: '#FF5E5B', surface: '#FFFFFF', ink: '#2B2350', accent: '#FFD23F' }, fonts: { display: 'Baloo 2', body: 'Plus Jakarta Sans' } };
const THEME_B = { colors: { ...THEME_A.colors, primary: '#3BB273', accent: '#4FD1C5' }, fonts: THEME_A.fonts };

const ship = (extra: Record<string, unknown> = {}): SceneElementData =>
  ({
    id: 'ship', type: 'illustration', name: 'Kapal', from: 0, transform: { x: 0, y: 0, width: 400 }, source: { libraryId: 'test/ship' },
    partMotion: [{ part: 'part-sail-front', preset: 'sway', amplitude: 4, speed: 0.5 }, { part: 'part-flag', preset: 'wave', amplitude: 10, speed: 1.2, phase: 0.3 }],
    ...extra,
  }) as SceneElementData;
const scene = (elements: SceneElementData[], extra: Partial<SceneData> = {}): SceneData =>
  ({ id: 's', storyboardId: 'sb', name: 's', recipe: 'object-spotlight', durationInFrames: 120, durationLocked: false, ambient: [], background: { kind: 'solid', color: '$bg' }, elements, ...extra }) as SceneData;
const doc = (s: SceneData): CompositionProps['doc'] => ({ settings: { aspect: '1:1', width: 1000, height: 1000, fps: 30, themeId: 'flat-2d', seed: 7 }, scenes: [s] });
const render = (s: SceneData, frame: number, over: Partial<CompositionProps> = {}) => {
  const warnings: string[] = [];
  const html = renderToStaticMarkup(
    <Composition doc={doc(s)} frame={frame} theme={THEME_A} outputWidth={1000} svgSource={(id) => (id === 'test/ship' ? SHIP_SVG : undefined)} assetUrl={(id) => (id === 'test/ship' ? 'gerak-asset://t/ship.svg' : undefined)} reportWarning={(m) => warnings.push(m)} {...over} />,
  );
  return { html, warnings };
};
const tag = (html: string, id: string) => new RegExp(`<[a-z]+[^>]*id="${id}"[^>]*>`).exec(html)?.[0] ?? '';

describe('partPose (gerak bagian)', () => {
  const sway = { preset: 'sway', amplitude: 10, speed: 0.5 } as const;
  it('semua preset menghasilkan nilai berhingga dan deterministik', () => {
    for (const preset of PART_PRESETS) {
      for (let t = 0; t < 4; t += 0.17) {
        const a = partPose({ preset, amplitude: 12, speed: 1.3, phase: 0.2 }, t, 1, 99);
        expect(JSON.stringify(a)).not.toMatch(/NaN|Infinity/);
        expect(partPose({ preset, amplitude: 12, speed: 1.3, phase: 0.2 }, t, 1, 99)).toEqual(a);
      }
    }
  });

  it('sway: berayun dalam ±amplitudo, periodik 1/speed, dan punya follow-through (bukan sinus murni)', () => {
    const angle = (t: number) => Number(/rotate\((-?[\d.]+)deg\)/.exec(partPose(sway, t, 1).transform)?.[1]);
    let max = 0;
    for (let t = 0; t < 2; t += 0.01) max = Math.max(max, Math.abs(angle(t)));
    expect(max).toBeLessThanOrEqual(10.001);
    expect(max).toBeGreaterThan(8);
    expect(angle(0.37)).toBeCloseTo(angle(0.37 + 2), 3); // periode = 1 / 0,5 = 2 dtk
    const pure = (t: number) => 10 * Math.sin(2 * Math.PI * 0.5 * t);
    expect(Math.abs(angle(0.3) - pure(0.3))).toBeGreaterThan(0.1);
  });

  it('bob: translateY dalam unit kanvas × px/unit; fase menggeser gelombang', () => {
    const y = (t: number, phase = 0) => Number(/translateY\((-?[\d.]+)px\)/.exec(partPose({ preset: 'bob', amplitude: 5, speed: 1, phase }, t, 2).transform)?.[1]);
    expect(y(0.25)).toBeCloseTo(10, 3); // 5 unit × 2 px
    expect(y(0, 0.25)).toBeCloseTo(10, 3);
  });

  it('spin: berputar terus (360°/siklus)', () => {
    expect(partPose({ preset: 'spin', amplitude: 0, speed: 2, phase: 0 }, 0.5, 1).transform).toBe('rotate(360deg)');
  });

  it('blink: menutup singkat tiap 1/speed detik, selebihnya tanpa transformasi', () => {
    const spec = { preset: 'blink', amplitude: 100, speed: 0.5 } as const; // tiap 2 dtk
    expect(partPose(spec, BLINK_SECONDS / 2, 1).transform).toBe('scaleY(0)');
    expect(partPose(spec, 1, 1).transform).toBe('');
    expect(partPose(spec, 2 + BLINK_SECONDS / 2, 1).transform).toBe('scaleY(0)');
    expect(partPose({ ...spec, amplitude: 50 }, BLINK_SECONDS / 2, 1).transform).toBe('scaleY(0.5)');
  });

  it('flicker: opasitas dalam [1−A/100, 1] dan laju DIJEPIT 3 Hz (aman WCAG 2.3.1) berapa pun speed', () => {
    for (let t = 0; t < 5; t += 0.05) {
      const o = partPose({ preset: 'flicker', amplitude: 60, speed: 2 }, t, 1, 5).opacity;
      expect(o).toBeGreaterThanOrEqual(0.4);
      expect(o).toBeLessThanOrEqual(1);
      expect(partPose({ preset: 'flicker', amplitude: 60, speed: 50 }, t, 1, 5)).toEqual(partPose({ preset: 'flicker', amplitude: 60, speed: FLICKER_MAX_HZ }, t, 1, 5));
    }
  });

  it('wave: rotasi + skew bersama', () => {
    expect(partPose({ preset: 'wave', amplitude: 10, speed: 1 }, 0.25, 1).transform).toMatch(/^rotate\(10deg\) skewX\(-?[\d.]+deg\)$/);
  });
});

describe('manipulasi markup', () => {
  it('findParts: hanya id part-* beserta pivot (default tengah); duplikat dan id lain diabaikan', () => {
    expect(findParts(SHIP_SVG)).toEqual([
      { id: 'part-hull', pivot: [0.5, 0.5] }, { id: 'part-sail-front', pivot: [0.5, 1] }, { id: 'part-flag', pivot: [0, 0.5] },
    ]);
    expect(findParts('<svg><g id="part-a"/><g id="part-a"/><g id="mast"/><g id="part-B"/></svg>').map((p) => p.id)).toEqual(['part-a']);
    expect(findParts('<svg><g id="part-x" data-pivot="oops"/></svg>')[0]?.pivot).toEqual([0.5, 0.5]);
  });

  it('applyPartPoses: hanya tag bagian yang diubah; pivot jadi transform-origin; style lama digabung', () => {
    const poses = new Map([['part-sail-front', { transform: 'rotate(5deg)', opacity: 1 }]]);
    const out = applyPartPoses(SHIP_SVG, poses, findParts(SHIP_SVG));
    expect(tag(out, 'part-sail-front')).toContain('style="transform-box:fill-box;transform-origin:50% 100%;transform:rotate(5deg)"');
    expect(tag(out, 'part-hull')).not.toContain('style');
    expect(tag(out, 'part-flag')).not.toContain('style');
    const merged = applyPartPoses('<svg><g id="part-a" style="fill:red"/></svg>', new Map([['part-a', { transform: 'rotate(1deg)', opacity: 0.5 }]]), [{ id: 'part-a', pivot: [0, 0] }]);
    expect(merged).toContain('style="fill:red;transform-box:fill-box;transform-origin:0% 0%;transform:rotate(1deg);opacity:0.5"');
  });

  it('applyDrawOn: garis tergambar sepanjang progress; selesai (≥1) = markup tidak berubah; isian muncul di akhir', () => {
    const half = applyDrawOn(SHIP_SVG, 0.5);
    expect(half).toContain('pathLength="1"');
    expect(half).toContain('stroke-dashoffset:0.5');
    expect(half).toContain('fill-opacity:0');
    expect(applyDrawOn(SHIP_SVG, 1)).toBe(SHIP_SVG);
    expect(applyDrawOn(SHIP_SVG, 0.9)).toMatch(/fill-opacity:0\.[1-9]/);
    expect(applyDrawOn(SHIP_SVG, -2)).toContain('stroke-dashoffset:1');
    expect(applyDrawOn('<svg><g id="x"/></svg>', 0.5)).toBe('<svg><g id="x"/></svg>'); // tanpa bentuk
  });

  it('drawOnProgress: dari state bila ada; drawOn:true memakai jendela enter.duration; tanpa keduanya undefined', () => {
    expect(drawOnProgress({ from: 0 }, 0.3, 10)).toBe(0.3);
    expect(drawOnProgress({ from: 0 }, undefined, 10)).toBeUndefined();
    expect(drawOnProgress({ from: 10, drawOn: true, enter: { duration: 20 } }, undefined, 10)).toBe(0);
    expect(drawOnProgress({ from: 10, drawOn: true, enter: { duration: 20 } }, undefined, 100)).toBe(1);
    const mid = drawOnProgress({ from: 0, drawOn: true, enter: { duration: 20 } }, undefined, 10)!;
    expect(mid).toBeGreaterThan(0.5); // easeOutCubic cepat di awal
  });

  it('fitRootSvg membuang width/height bawaan dan memenuhi pembungkus; rootViewBox membaca viewBox', () => {
    const out = fitRootSvg(SHIP_SVG);
    expect(out).toMatch(/^<svg[^>]*width="100%" height="100%">/);
    expect(out.match(/width="/g)?.length).toBeGreaterThan(1); // atribut width pada <rect>/<path> tidak ikut dihapus
    expect(out).not.toContain('width="400"');
    expect(rootViewBox(SHIP_SVG)).toEqual([0, 0, 400, 300]);
    expect(rootViewBox('<svg viewBox="oops">')).toBeUndefined();
    expect(rootViewBox('<svg viewBox="0 0 0 10">')).toBeUndefined();
  });

  it('paletteStyle: token tema → --p-*, penimpaan menang', () => {
    expect(paletteStyle({ primary: '#111', ink: '#222' }, { primary: '#999' })).toEqual({ '--p-primary': '#999', '--p-ink': '#222' });
  });

  it('patchTags tidak merusak tag swa-tutup dan tidak menimpa atribut yang sudah ada', () => {
    const out = patchTags('<svg><path pathLength="2" d="M0 0"/></svg>', (t) => (t === 'path' ? { attrs: { pathLength: '1' } } : undefined));
    expect(out).toContain('pathLength="2"');
    expect(out).not.toContain('pathLength="1"');
    expect(out).toContain('d="M0 0"/>');
  });
});

describe('IllustrationView — AC T-141', () => {
  it('layar bergoyang di pivotnya TERPISAH dari badan kapal; bendera berkibar dengan pivot sendiri', () => {
    const { html, warnings } = render(scene([ship()]), 20);
    expect(warnings).toEqual([]);
    const sail = tag(html, 'part-sail-front');
    expect(sail).toMatch(/transform-origin:50% 100%;transform:rotate\(-?[\d.]+deg\)/);
    expect(tag(html, 'part-flag')).toMatch(/transform-origin:0% 50%;transform:rotate\(-?[\d.]+deg\) skewX/);
    expect(tag(html, 'part-hull')).not.toContain('transform');
    expect(html).toContain('data-gk-parts="part-hull part-sail-front part-flag"');
    expect(render(scene([ship()]), 20).html).toBe(html);
    expect(render(scene([ship()]), 35).html).not.toBe(html);
  });

  it('mengganti palet tema mengubah warna prop TANPA mengedit SVG', () => {
    const a = render(scene([ship()]), 10).html;
    const b = render(scene([ship()]), 10, { theme: THEME_B }).html;
    expect(a).toContain('--p-primary:#FF5E5B');
    expect(b).toContain('--p-primary:#3BB273');
    expect(a).toContain('fill="var(--p-primary)"');
    expect(b).toContain('fill="var(--p-primary)"'); // SVG-nya identik
    expect(a.replace(/--p-[a-z0-9]+:#[0-9A-Fa-f]+;?/g, '')).toBe(b.replace(/--p-[a-z0-9]+:#[0-9A-Fa-f]+;?/g, ''));
  });

  it('palette elemen menimpa tema (token $ diresolusi)', () => {
    const { html } = render(scene([ship({ palette: [{ name: 'primary', color: '#123456' }, { name: 'accent', color: '$ink' }] })]), 10);
    expect(html).toContain('--p-primary:#123456');
    expect(html).toContain('--p-accent:#2B2350');
  });

  it('bagian yang tidak ada di SVG → peringatan, tanpa crash dan tanpa gerak liar', () => {
    const { html, warnings } = render(scene([ship({ partMotion: [{ part: 'part-tidak-ada', preset: 'sway', amplitude: 3, speed: 1 }] })]), 10);
    expect(warnings.join(' ')).toContain('part-tidak-ada');
    expect(html).toContain('data-gk-illustration');
  });

  it('beberapa gerak pada satu bagian digabung (transformasi berurutan)', () => {
    const { html } = render(scene([ship({ partMotion: [{ part: 'part-flag', preset: 'sway', amplitude: 3, speed: 1 }, { part: 'part-flag', preset: 'bob', amplitude: 2, speed: 1 }] })]), 8);
    expect(tag(html, 'part-flag')).toMatch(/transform:rotate\(-?[\d.]+deg\) translateY\(-?[\d.]+px\)/);
  });

  it('gerak dimulai dari `from` elemen (sebelum itu pose diam)', () => {
    const early = tag(render(scene([ship({ from: 30 })]), 30).html, 'part-sail-front');
    expect(early).toContain('rotate(');
    const t0 = partPose({ preset: 'sway', amplitude: 4, speed: 0.5 }, 0, 1).transform;
    expect(early).toContain(`transform:${t0}`);
  });

  it('rimLight: filter tepi cahaya dengan warna preset dan arah dari lighting adegan', () => {
    const lit = render(scene([ship({ rimLight: true })], { lighting: { preset: 'night-moon', direction: 270 } }), 5).html;
    expect(lit).toContain(`flood-color="${LIGHT_COLORS['night-moon']}"`);
    expect(lit).toMatch(/<feOffset in="SourceAlpha" dx="3\.5" dy="0"/); // cahaya dari kiri → bentuk digeser ke kanan
    expect(lit).toMatch(/data-gk-art="" style="[^"]*filter:url\(#gk-rim-/);
    const none = render(scene([ship()]), 5).html;
    expect(none).not.toContain('feOffset');
    expect(none).not.toContain('gk-rim');
  });

  it('rimLight tanpa lighting memakai bawaan (kiri-atas, krem hangat)', () => {
    const html = render(scene([ship({ rimLight: true })]), 5).html;
    expect(html).toContain(`flood-color="${DEFAULT_LIGHTING.color}"`);
  });

  it('line-boil organik aktif deterministik pada tema bertekstur paper (6 fps, tanpa kedip opasitas)', () => {
    const paperTheme = { ...THEME_A, look: { texture: { kind: 'paper' as const, opacity: 0.05 } } };
    const f0 = render(scene([ship()]), 0, { theme: paperTheme }).html;
    const f2 = render(scene([ship()]), 2, { theme: paperTheme }).html;
    const f6 = render(scene([ship()]), 6, { theme: paperTheme }).html;
    expect(f0).toContain('feDisplacementMap');
    expect(f0).toContain('data-gk-boil="');
    // Frame 0 dan 2 masih di langkah 6-fps yang sama → seed boil identik; frame 6 berpindah langkah.
    const seedOf = (h: string) => /data-gk-boil="(\d+)"/.exec(h)?.[1];
    expect(seedOf(f0)).toBe(seedOf(f2));
    expect(seedOf(f0)).not.toBe(seedOf(f6));
  });

  it('drawOn: garis tergambar saat masuk, selesai = identik dengan tanpa drawOn', () => {
    const early = render(scene([ship({ drawOn: true, enter: { preset: 'fade', duration: 40 }, partMotion: [] })]), 6).html;
    expect(early).toContain('stroke-dashoffset');
    const late = render(scene([ship({ drawOn: true, enter: { preset: 'fade', duration: 40 }, partMotion: [] })]), 100).html;
    const plain = render(scene([ship({ partMotion: [], enter: { preset: 'fade', duration: 40 } })]), 100).html;
    expect(late).not.toContain('stroke-dasharray');
    expect(late.replace(/ data-gk-parts="[^"]*"/, '')).toBe(plain.replace(/ data-gk-parts="[^"]*"/, ''));
  });

  it('ukuran: lebar saja → tinggi dari viewBox (aspect-ratio 400/300); tanpa ukuran → 300 unit', () => {
    expect(render(scene([ship()]), 5).html).toContain('aspect-ratio:400 / 300');
    const none = render(scene([ship({ transform: { x: 0, y: 0 } })]), 5).html;
    expect(none).toContain('width:300px');
  });

  it('aksesibilitas: role img + label dari a11yLabel atau nama layer', () => {
    expect(render(scene([ship()]), 5).html).toContain('role="img" aria-label="Kapal"');
    expect(render(scene([ship({ a11yLabel: 'Kapal jong berlayar' })]), 5).html).toContain('aria-label="Kapal jong berlayar"');
  });

  it('source.request (belum digambar AI) → penanda dengan peringatan, bukan crash', () => {
    const { html, warnings } = render(scene([ship({ source: { request: 'kapal jong dua layar' } })]), 5);
    expect(html).toContain('data-gk-missing');
    expect(warnings.join(' ')).toContain('kapal jong dua layar');
  });

  it('aset tidak ditemukan → penanda; markup berbahaya ditolak dan dilaporkan', () => {
    expect(render(scene([ship({ source: { libraryId: 'tidak/ada' } })]), 5, { svgSource: () => undefined, assetUrl: () => undefined }).html).toContain('data-gk-missing');
    const evil = render(scene([ship()]), 5, { svgSource: () => '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' });
    expect(evil.html).toContain('data-gk-missing');
    expect(evil.html).not.toContain('alert');
    expect(evil.warnings.join(' ')).toContain('ditolak');
  });

  it('sanitizer renderer dipakai bila disediakan', () => {
    const { html } = render(scene([ship({ partMotion: [] })]), 5, { sanitizeSvg: (m) => m.replace('fill="var(--p-accent)"', 'fill="#000"') });
    expect(html).toContain('fill="#000"');
  });
});

describe('elemen svg inline: drawOn (melengkapi T-023)', () => {
  const svgEl = (extra: Record<string, unknown> = {}): SceneElementData =>
    ({ id: 'g', type: 'svg', name: 'Garis', from: 0, transform: { x: 0, y: 0, width: 200, height: 200 }, markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0 L10 10" stroke="#fff" fill="none"/></svg>', ...extra }) as SceneElementData;
  it('drawOn:true menggambar garis seiring waktu dan selesai identik dengan SVG biasa', () => {
    const early = render(scene([svgEl({ drawOn: true, enter: { preset: 'fade', duration: 30 } })]), 5).html;
    expect(early).toContain('stroke-dasharray:1');
    const done = render(scene([svgEl({ drawOn: true, enter: { preset: 'fade', duration: 30 } })]), 100).html;
    expect(done).not.toContain('stroke-dasharray');
    expect(render(scene([svgEl()]), 5).html).not.toContain('stroke-dasharray');
  });
  it('preset draw-on pada svg juga menggambar garis', () => {
    expect(render(scene([svgEl({ enter: { preset: 'draw-on', duration: 30 } })]), 10).html).toContain('stroke-dashoffset');
  });
});

describe('lighting', () => {
  it('lightingOf: bawaan tanpa adegan; preset → warna; direction opsional', () => {
    expect(lightingOf(undefined)).toEqual(DEFAULT_LIGHTING);
    expect(lightingOf({ preset: 'sunset' })).toEqual({ direction: DEFAULT_LIGHTING.direction, color: LIGHT_COLORS.sunset });
    expect(lightingOf({ preset: 'studio', direction: 90 }).direction).toBe(90);
  });
  it('rimOffset: tepi yang menghadap cahaya terbuka → bentuk digeser BERLAWANAN arah cahaya', () => {
    expect(rimOffset(0, 2)).toEqual({ dx: -0, dy: 2 }); // cahaya dari atas → geser ke bawah
    expect(rimOffset(90, 2)).toEqual({ dx: -2, dy: 0 }); // dari kanan → geser ke kiri
    expect(rimOffset(180, 2).dy).toBe(-2);
    expect(rimOffset(270, 2).dx).toBe(2);
  });
});

describe('berkas uji visual', () => {
  it('visual/assets/test-ship.svg sama dengan SHIP_SVG', () => {
    expect(readFileSync(join(import.meta.dirname, '../../visual/assets/test-ship.svg'), 'utf8').trim()).toBe(SHIP_SVG);
  });
});
