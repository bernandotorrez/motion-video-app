import cinematicFixture from '../../../../tests/fixtures/spec-v1-cinematic.json';
import type { BackgroundData, ProjectDocumentData, SceneData, TransitionData } from '@gerak/scene-spec';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createStageContext, StageProvider } from '../stage/context';
import { BackgroundView } from './background';
import { cameraAt, IDENTITY_CAMERA } from './camera';
import { Composition, type CompositionProps } from './Composition';
import { transitionLayers } from './transitions';

const THEME = { colors: { bg: '#0C2A33', ink: '#F4EBD0', accent: '#FF9A52' }, fonts: { display: 'Baloo 2', body: 'Jakarta' } };

describe('cameraAt', () => {
  const cam = { keyframes: [{ frame: 0, x: 0, y: 0, zoom: 1 }, { frame: 100, x: 40, y: -20, zoom: 1.2, rotation: 10 }] };

  it('tanpa keyframe = kamera diam; satu keyframe = posisi tetap', () => {
    expect(cameraAt(undefined, 50)).toEqual(IDENTITY_CAMERA);
    expect(cameraAt({ keyframes: [{ frame: 10, x: 5, y: 6, zoom: 2 }] }, 99)).toEqual({ x: 5, y: 6, zoom: 2, rotation: 0 });
  });

  it('interpolasi easeInOutSine: tepat di tengah = titik tengah, ujung ditahan', () => {
    const near = (actual: ReturnType<typeof cameraAt>, e: ReturnType<typeof cameraAt>) => {
      for (const k of ['x', 'y', 'zoom', 'rotation'] as const) expect(actual[k]).toBeCloseTo(e[k], 9);
    };
    near(cameraAt(cam, 50), { x: 20, y: -10, zoom: 1.1, rotation: 5 });
    near(cameraAt(cam, 0), { x: 0, y: 0, zoom: 1, rotation: 0 });
    near(cameraAt(cam, 100), { x: 40, y: -20, zoom: 1.2, rotation: 10 });
    near(cameraAt(cam, 999), { x: 40, y: -20, zoom: 1.2, rotation: 10 });
    near(cameraAt(cam, -20), { x: 0, y: 0, zoom: 1, rotation: 0 });
  });

  it('easeInOutSine: lambat di awal dan akhir (ke-25% jalan < 25% jarak)', () => {
    expect(cameraAt(cam, 25).x).toBeLessThan(10);
    expect(cameraAt(cam, 75).x).toBeGreaterThan(30);
  });

  it('keyframe dengan frame sama tidak merusak (dipisah 1e-6)', () => {
    const r = cameraAt({ keyframes: [{ frame: 10, x: 0, y: 0, zoom: 1 }, { frame: 10, x: 50, y: 0, zoom: 1 }, { frame: 20, x: 100, y: 0, zoom: 1 }] }, 15);
    expect(Number.isFinite(r.x)).toBe(true);
  });
});

describe('transitionLayers', () => {
  const base = { width: 1080, height: 1920, seed: 1, frame: 0 };
  const types: TransitionData['type'][] = ['cut', 'crossfade', 'slide', 'wipe', 'zoom', 'circle-reveal', 'glitch', 'page-turn', 'whip-pan', 'match-cut', 'ornament-wipe', 'ink-bleed', 'dip-to-color'];
  const at = (type: TransitionData['type'], progress: number, extra = {}) => transitionLayers({ ...base, type, progress, ...extra });

  it('mencakup seluruh tipe transisi di spesifikasi (13)', () => {
    expect(types).toHaveLength(13);
  });

  it.each(types)('%s: nilai berhingga dan tanpa NaN di seluruh kemajuan 0..1', (type) => {
    for (let k = 0; k <= 20; k++) {
      const json = JSON.stringify(at(type, k / 20, { direction: 'right' }));
      expect(json).not.toContain('NaN');
      expect(json).not.toContain('Infinity');
    }
  });

  it('cut tidak mengubah apa pun', () => {
    expect(at('cut', 0.5)).toEqual({ outgoing: {}, incoming: {}, overlay: undefined });
  });

  it('crossfade: keluar memudar dan masuk muncul, jumlah opacity ≈ 1', () => {
    const a = at('crossfade', 0);
    const m = at('crossfade', 0.5);
    expect(a).toMatchObject({ outgoing: { opacity: 1 }, incoming: { opacity: 0 } });
    expect(Number(m.outgoing.opacity) + Number(m.incoming.opacity)).toBeCloseTo(1, 3);
    expect(at('crossfade', 1)).toMatchObject({ outgoing: { opacity: 0 }, incoming: { opacity: 1 } });
  });

  it('slide: adegan masuk datang dari sisi `direction`', () => {
    expect(at('slide', 0, { direction: 'left' }).incoming.transform).toBe('translate(-1080px, 0px)');
    expect(at('slide', 0, { direction: 'right' }).incoming.transform).toBe('translate(1080px, 0px)');
    expect(at('slide', 0, { direction: 'up' }).incoming.transform).toBe('translate(0px, -1920px)');
    expect(at('slide', 1, { direction: 'left' }).incoming.transform).toBe('translate(0px, 0px)');
    // adegan keluar terdorong ke sisi berlawanan
    expect(String(at('slide', 1, { direction: 'left' }).outgoing.transform)).toContain('324px'); // +30% lebar
  });

  it('wipe: adegan masuk terungkap dari sisi asalnya', () => {
    expect(at('wipe', 0, { direction: 'left' }).incoming.clipPath).toBe('inset(0 100% 0 0)');
    expect(at('wipe', 0.5, { direction: 'left' }).incoming.clipPath).toBe('inset(0 50% 0 0)');
    expect(at('wipe', 0, { direction: 'right' }).incoming.clipPath).toBe('inset(0 0 0 100%)');
    expect(at('wipe', 0, { direction: 'down' }).incoming.clipPath).toBe('inset(100% 0 0 0)');
    expect(at('wipe', 1, { direction: 'left' }).incoming.clipPath).toBe('inset(0 0% 0 0)');
  });

  it('dip-to-color: penutup warna mencapai penuh di tengah dan 0 di ujung; warna bisa diatur', () => {
    expect(at('dip-to-color', 0).overlay).toMatchObject({ opacity: 0, backgroundColor: '#000000' });
    expect(at('dip-to-color', 0.5, { dipColor: '#112233' }).overlay).toMatchObject({ opacity: 1, backgroundColor: '#112233' });
    expect(at('dip-to-color', 1).overlay).toMatchObject({ opacity: 0 });
    expect(at('dip-to-color', 0.25).outgoing.opacity).toBe(1);
    expect(at('dip-to-color', 0.75).incoming.opacity).toBe(1);
  });

  it('tidak ada transisi yang menyalakan opacity berkedip: perubahan opacity paling banyak satu kali ganti arah', () => {
    for (const type of types) {
      for (const layer of ['outgoing', 'incoming'] as const) {
        const series = Array.from({ length: 41 }, (_, k) => at(type, k / 40, { direction: 'left', frame: k * 2 })[layer].opacity).map((o) => (o === undefined ? 1 : Number(o)));
        let reversals = 0;
        for (let i = 2; i < series.length; i++) {
          const d1 = series[i - 1]! - series[i - 2]!;
          const d2 = series[i]! - series[i - 1]!;
          if (d1 * d2 < 0) reversals++;
        }
        expect(reversals, `${type}/${layer}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('glitch: jitter posisi deterministik dan mengecil sampai nol', () => {
    expect(at('glitch', 0.2, { frame: 6 })).toEqual(at('glitch', 0.2, { frame: 6 }));
    expect(at('glitch', 1, { frame: 6 }).incoming.transform).toBe('translateX(0px)');
  });

  it('ornament-wipe dan page-turn menghasilkan overlay cahaya/lipatan di tengah transisi', () => {
    const ow = at('ornament-wipe', 0.5, { direction: 'left' });
    expect(ow.incoming.clipPath).toBe('inset(0 50% 0 0)');
    expect(ow.overlay?.mixBlendMode).toBe('screen');
    expect(Number(ow.overlay?.opacity)).toBeGreaterThan(0.5);

    const pt = at('page-turn', 0.5);
    expect(pt.incoming.clipPath).toContain('polygon(');
    expect(Number(pt.overlay?.opacity)).toBeGreaterThan(0.3);
  });
});

describe('BackgroundView', () => {
  const stage = createStageContext({ width: 1080, height: 1920, fps: 30, seed: 1, theme: THEME, assetUrl: (id) => (id === 'bg1' ? 'gerak-asset://p/bg.jpg' : undefined) });
  const render = (background: BackgroundData, frame = 0) =>
    renderToStaticMarkup(<StageProvider value={stage}><BackgroundView background={background} frame={frame} /></StageProvider>);

  it('solid memakai token tema', () => {
    expect(render({ kind: 'solid', color: '$bg' })).toContain('background-color:#0C2A33');
  });

  it('gradient: sudut dan stop; shift menggeser posisi seiring frame', () => {
    const g: BackgroundData = { kind: 'gradient', angle: 180, stops: [{ color: '#000000', pos: 0 }, { color: '$accent', pos: 1 }] };
    expect(render(g)).toContain('linear-gradient(180deg, #000000 0%, #FF9A52 100%)');
    const shifting: BackgroundData = { ...g, animate: 'shift' };
    expect(render(shifting, 0)).not.toBe(render(shifting, 150));
    expect(render(shifting, 90)).toBe(render(shifting, 90));
  });

  it.each(['dots', 'grid', 'stripes', 'waves', 'confetti'] as const)('pola %s menghasilkan gambar latar', (pattern) => {
    const out = render({ kind: 'pattern', pattern, color: '#FFFFFF', bg: '#000000', scale: 1 });
    expect(out).toContain('background-image');
    expect(out).toContain('background-color:#000000');
  });

  it('pola bergeser (drift) seiring frame', () => {
    const p: BackgroundData = { kind: 'pattern', pattern: 'dots', color: '#FFFFFF', bg: '#000000', scale: 1, drift: 2 };
    expect(render(p, 0)).not.toBe(render(p, 30));
  });

  it.each(['paper', 'chalkboard', 'parchment', 'noise'] as const)('tekstur %s: SVG feTurbulence dengan seed tetap', (texture) => {
    const out = render({ kind: 'texture', texture });
    expect(out).toContain('feTurbulence');
    expect(out).toContain('seed="7"');
    expect(render({ kind: 'texture', texture })).toBe(out);
  });

  it('gambar: URL aset, blur, dan peredupan; aset hilang → hitam + peringatan', () => {
    const out = render({ kind: 'image', assetId: 'bg1', blur: 5, dim: 0.4 });
    expect(out).toContain('src="gerak-asset://p/bg.jpg"');
    expect(out).toContain('blur(5.4px)');
    expect(out).toContain('opacity:0.4');
    const warnings: string[] = [];
    const quiet = createStageContext({ width: 100, height: 100, fps: 30, seed: 1, reportWarning: (m) => warnings.push(m) });
    const missing = renderToStaticMarkup(<StageProvider value={quiet}><BackgroundView background={{ kind: 'image', assetId: 'nope' }} frame={0} /></StageProvider>);
    expect(missing).toContain('data-gk-bg="image-missing"');
    expect(warnings.join(' ')).toContain('nope');
  });
});

describe('Composition', () => {
  type MiniDoc = CompositionProps['doc'];
  const scene = (id: string, durationInFrames: number, extra: Partial<SceneData> = {}): SceneData =>
    ({
      id, storyboardId: 'sb', name: id, recipe: 'quote-kinetic', durationInFrames, durationLocked: false, ambient: [],
      background: { kind: 'solid', color: '$bg' },
      elements: [
        { id: `${id}-bawah`, type: 'shape', shape: 'rect', name: 'bawah', from: 0, transform: { x: 0, y: 0, width: 100, height: 100 } },
        { id: `${id}-atas`, type: 'shape', shape: 'circle', name: 'atas', from: 0, transform: { x: 0, y: 0, width: 50, height: 50 } },
      ],
      ...extra,
    }) as unknown as SceneData;
  const doc = (...scenes: SceneData[]): MiniDoc => ({ settings: { aspect: '9:16', width: 1080, height: 1920, fps: 30, themeId: 'flat-2d', seed: 42 }, scenes });
  const html = (d: MiniDoc, frame: number, extra: Partial<CompositionProps> = {}) =>
    renderToStaticMarkup(<Composition doc={d} frame={frame} theme={THEME} {...extra} />);
  const sceneIds = (out: string) => [...out.matchAll(/data-gk-scene="([^"]+)"/g)].map((m) => m[1]);

  it('proyek tanpa adegan menghasilkan kanvas hitam kosong', () => {
    const out = html(doc(), 0);
    expect(out).toContain('data-gk-composition');
    expect(out).toContain('width:1080px;height:1920px');
    expect(out).not.toContain('data-gk-scene');
  });

  it('elemen dirender berurutan z: indeks 0 paling belakang (lebih dulu di DOM)', () => {
    const out = html(doc(scene('a', 60)), 10);
    expect(out.indexOf('a-bawah')).toBeGreaterThan(-1);
    expect(out.indexOf('a-bawah')).toBeLessThan(out.indexOf('a-atas'));
  });

  it('outputWidth mengecilkan keluaran dengan rasio sama (preview adaptif)', () => {
    const out = html(doc(scene('a', 60)), 10, { outputWidth: 540 });
    expect(out).toContain('width:540px;height:960px');
  });

  it('hanya adegan aktif yang dirender; dua adegan selama transisi (keluar di bawah, masuk di atas)', () => {
    const d = doc(scene('a', 60), scene('b', 60, { transitionIn: { type: 'crossfade', duration: 12 } }));
    expect(sceneIds(html(d, 30))).toEqual(['a']);
    expect(sceneIds(html(d, 66))).toEqual(['a', 'b']); // frame lokal 6 dari 12
    expect(sceneIds(html(d, 72))).toEqual(['b']); // transisi selesai
    const mid = html(d, 66);
    expect(mid).toMatch(/data-gk-scene="a" style="[^"]*opacity:0\.5/);
    expect(mid).toMatch(/data-gk-scene="b" style="[^"]*opacity:0\.5/);
  });

  it('adegan pertama dengan dip-to-color memakai penutup warna tema ($bg), lalu hilang', () => {
    const d = doc(scene('a', 60, { transitionIn: { type: 'dip-to-color', duration: 12 } }));
    const early = html(d, 6);
    expect(early).toContain('data-gk-overlay');
    expect(early).toContain('background-color:#0C2A33');
    expect(html(d, 20)).not.toContain('data-gk-overlay');
  });

  it('kamera: zoom dan geser diterapkan per elemen sesuai depth (default 0,3 → 70% gerak kamera)', () => {
    const d = doc(scene('a', 100, { camera: { keyframes: [{ frame: 0, x: 0, y: 0, zoom: 1 }, { frame: 100, x: 20, y: 0, zoom: 1.5 }] } }));
    expect(html(d, 0)).toContain('translate(0px, 0px) scale(1) rotate(0deg)');
    expect(html(d, 99)).toMatch(/scale\(1\.34\d+\)/); // 1 + 0,49 × 0,7
  });

  it('bingkai area aman: posisi dan ukuran sesuai safeRect (9:16 mencadangkan 15% bawah)', () => {
    const out = html(doc(scene('a', 60)), 10, { showSafeArea: true });
    expect(out).toContain('data-gk-safe-area');
    expect(out).toContain('left:54px');
    expect(out).toContain('width:972px');
    expect(html(doc(scene('a', 60)), 10)).not.toContain('data-gk-safe-area');
  });

  it('deterministik: props sama → HTML identik; frame berbeda → berbeda', () => {
    const d = doc(scene('a', 60, { elements: [{ id: 'p', type: 'particles', name: 'p', from: 0, transform: { x: 0, y: 0 }, preset: 'snow', count: 20, colors: ['#FFFFFF'] } as never] }));
    expect(html(d, 20)).toBe(html(d, 20));
    expect(html(d, 20)).not.toBe(html(d, 21));
  });

  it('token tema yang tidak dikenal dilaporkan namun komposisi tetap dirender', () => {
    const warnings: string[] = [];
    const d = doc(scene('a', 60, { background: { kind: 'solid', color: '$hantu' } }));
    const out = html(d, 10, { reportWarning: (m) => warnings.push(m) });
    expect(out).toContain('#FF00FF');
    expect(warnings.join(' ')).toContain('$hantu');
  });

  it('fixture sinematik: satu frame dirender penuh; yang belum didukung hanya dilaporkan', () => {
    const fixture = cinematicFixture as unknown as ProjectDocumentData;
    const warnings: string[] = [];
    const out = html(fixture, 90, { reportWarning: (m) => warnings.push(m), assetUrl: () => undefined });
    expect(out).toContain('HILANG');
    expect(sceneIds(out)).toEqual(['s1']);
    // Ilustrasi (T-141) dan ornamen (T-143) kini didukung, tetapi aset pustaka belum ada → ditandai hilang,
    // dilaporkan, dan render tetap berjalan.
    expect(warnings.some((w) => w.includes('Ilustrasi cine/'))).toBe(true);
    expect(warnings.some((w) => w.includes('Ornamen cine/'))).toBe(true);
    expect(warnings.some((w) => w.includes('belum didukung'))).toBe(false);
  });

  it('mode render menilai frame pecahan (sub-frame motion blur): elemen bergerak bergeser, elemen diam tetap identik', () => {
    const d = doc(
      scene('a', 30, {
        elements: [
          {
            id: 'fast',
            type: 'shape',
            name: 'Fast',
            from: 0,
            transform: { x: 0, y: 0, width: 40, height: 40 },
            shape: 'rect',
            fill: '#FFFFFF',
            keyframes: { x: [{ frame: 0, value: -200, easing: 'linear' }, { frame: 10, value: 200 }] },
          } as never,
          {
            id: 'still',
            type: 'shape',
            name: 'Still',
            from: 0,
            transform: { x: 10, y: 20, width: 40, height: 40 },
            shape: 'rect',
            fill: '#FF0000',
          } as never,
        ],
      }),
    );
    const a = html(d, 5, { mode: 'render' });
    const b = html(d, 5.5, { mode: 'render' });
    const box = (s: string, id: string) => s.match(new RegExp(`data-gk-el="${id}"[^>]*>`))?.[0];
    expect(box(a, 'fast')).not.toBe(box(b, 'fast'));
    expect(box(a, 'still')).toBe(box(b, 'still'));
  });

  it('sceneKit dirender berlapis paralaks per part-* dan scene.lighting menambah overlay pencahayaan', () => {
    const kitSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 240"><defs><linearGradient id="g"><stop offset="0%" stop-color="var(--p-bg)"/></linearGradient></defs><g id="part-sky" data-pivot="0.5,0.5"><rect width="360" height="240" fill="url(#g)"/></g><g id="part-far" data-pivot="0.5,0.8"><path d="M0 150 L360 150 L360 240 L0 240 Z"/></g><g id="part-near" data-pivot="0.5,0.9"><path d="M0 190 L360 190 L360 240 L0 240 Z"/></g></svg>';
    const d = doc(
      scene('k', 90, {
        sceneKit: { kitId: 'test/sea-night' },
        lighting: { preset: 'golden-hour', direction: 300 },
        camera: { keyframes: [{ frame: 0, x: 0, y: 0, zoom: 1 }, { frame: 90, x: 100, y: 0, zoom: 1.2 }] },
      }),
    );
    const out = html(d, 45, { svgSource: (id) => (id === 'test/sea-night' ? kitSvg : undefined) });
    expect(out).toContain('data-gk-scene-kit="test/sea-night"');
    expect(out).toContain('data-gk-kit-layer="part-sky"');
    expect(out).toContain('data-gk-kit-layer="part-far"');
    expect(out).toContain('data-gk-kit-layer="part-near"');
    expect(out).toContain('data-gk-lighting="golden-hour"');
    // Urutan kedalaman: part-sky (0.98) < part-far (0.84) < part-near (0.48) < elemen depan
    expect(out.indexOf('data-gk-kit-layer="part-sky"')).toBeLessThan(out.indexOf('data-gk-kit-layer="part-near"'));
    expect(out.indexOf('data-gk-kit-layer="part-near"')).toBeLessThan(out.indexOf('data-gk-el="k-bawah"'));
  });
});
