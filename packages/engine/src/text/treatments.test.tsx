import { GOLD_METAL_STOPS, TEXT_TREATMENTS, type SceneData, type SceneElementData } from '@gerak/scene-spec';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Composition, type CompositionProps } from '../scene/Composition';
import { NEON_FLICKER_HZ, SHIMMER_DELAY, SHIMMER_FRAMES, shimmerProgress, treatmentCss, writeOnProgress, type TreatmentInput } from './treatments';

const THEME = { colors: { bg: '#0C2A33', ink: '#F4EBD0', accent: '#FF9A52', outline: '#2B2350' }, fonts: { display: 'Baloo 2', body: 'Plus Jakarta Sans' } };
const headline = (extra: Record<string, unknown> = {}): SceneElementData =>
  ({ id: 'judul', type: 'text', name: 'Judul', from: 0, text: 'Kerajaan yang namanya ==HILANG==', transform: { x: 0, y: 0, width: 800 }, style: { font: '$display', size: 100, weight: 700, color: '$ink', align: 'center', highlightColor: '$accent' }, ...extra }) as SceneElementData;
const scene = (elements: SceneElementData[]): SceneData =>
  ({ id: 's', storyboardId: 'sb', name: 's', recipe: 'quote-kinetic', durationInFrames: 200, durationLocked: false, ambient: [], background: { kind: 'solid', color: '$bg' }, elements }) as SceneData;
const doc = (s: SceneData): CompositionProps['doc'] => ({ settings: { aspect: '1:1', width: 1000, height: 1000, fps: 30, themeId: 'flat-2d', seed: 5 }, scenes: [s] });
const render = (el: SceneElementData, frame: number) => renderToStaticMarkup(<Composition doc={doc(scene([el]))} frame={frame} theme={THEME} outputWidth={1000} />);
const blockStyle = (html: string) => /data-gk-el="judul"[^>]*style="([^"]*)"/.exec(html)?.[1] ?? '';

const input = (treatment: TreatmentInput['treatment'], extra: Partial<TreatmentInput> = {}): TreatmentInput => ({
  treatment, color: '#F4EBD0', kind: 'block', frame: 0, from: 0, enterDuration: 20, outline: '#2B2350', seed: 3, filterId: 'f1', ...extra,
});

describe('8 treatment (docs/10 §7.1)', () => {
  it('semua treatment di skema punya implementasi CSS deterministik tanpa NaN', () => {
    expect(TEXT_TREATMENTS).toHaveLength(8);
    for (const t of TEXT_TREATMENTS) {
      for (const kind of ['block', 'inline'] as const) {
        const a = treatmentCss(input(t, { kind, frame: 77 }));
        expect(JSON.stringify(a.css)).not.toMatch(/NaN|Infinity/);
        expect(JSON.stringify(treatmentCss(input(t, { kind, frame: 77 })).css)).toBe(JSON.stringify(a.css));
      }
    }
  });

  it('gold-metal: gradien 4 stop memakai teks sebagai klip, isi transparan, bevel + glow lewat filter (bukan text-shadow)', () => {
    const { css } = treatmentCss(input('gold-metal'));
    for (const stop of GOLD_METAL_STOPS) expect(String(css.backgroundImage)).toContain(stop);
    expect(css).toMatchObject({ WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent', color: 'transparent' });
    expect(css.filter).toContain('drop-shadow');
    // Isi transparan: bayangan warisan blok (mis. ink-serif) akan tembus dan menjadi gumpalan gelap.
    expect(css.textShadow).toBe('none');
  });

  it('gold-metal: shimmer menyapu SATU kali (mulai setelah masuk + 8 frame, 36 frame), di luar itu tak ada lapisan kilau', () => {
    expect(shimmerProgress(0, 0, 20)).toBe(0);
    expect(shimmerProgress(20 + SHIMMER_DELAY, 0, 20)).toBe(0);
    expect(shimmerProgress(20 + SHIMMER_DELAY + SHIMMER_FRAMES / 2, 0, 20)).toBe(0.5);
    expect(shimmerProgress(500, 0, 20)).toBe(1);
    const sheen = (frame: number) => String(treatmentCss(input('gold-metal', { frame })).css.backgroundImage).includes('rgba(255,255,255,0.9)');
    expect(sheen(10)).toBe(false); // sebelum
    expect(sheen(28 + 18)).toBe(true); // sedang menyapu
    expect(sheen(28 + 36)).toBe(false); // selesai: identik dengan keadaan tanpa kilau
    expect(treatmentCss(input('gold-metal', { frame: 200 })).css).toEqual(treatmentCss(input('gold-metal', { frame: 5 })).css);
    // posisi kilau bergerak monoton kiri → kanan
    const pos = (frame: number) => Number(/^(-?[\d.]+)%/.exec(String(treatmentCss(input('gold-metal', { frame })).css.backgroundPosition))?.[1]);
    expect(pos(28 + 24)).toBeLessThan(pos(28 + 10));
  });

  it('ink-serif: bleed tinta lewat filter SVG ber-seed tetap + bayangan lembut', () => {
    const { css, defs } = treatmentCss(input('ink-serif', { seed: 1234 }));
    expect(css.filter).toBe('url(#f1)');
    expect(String(css.textShadow)).toContain('rgba(30,20,10');
    const html = renderToStaticMarkup(<>{defs}</>);
    expect(html).toContain('<feTurbulence');
    expect(html).toContain('seed="238"'); // (1234 % 997) + 1
    expect(html).toContain('id="f1"');
  });

  it('chunky-sticker: sangat tebal, outline putih tebal di luar isian, bayangan offset', () => {
    const { css } = treatmentCss(input('chunky-sticker'));
    expect(css).toMatchObject({ fontWeight: 800, WebkitTextStroke: '0.2em #FFFFFF', paintOrder: 'stroke fill' });
    expect(String(css.textShadow)).toMatch(/^0\.05em 0\.09em 0 rgba/);
  });

  it('poster-shadow: bayangan panjang 45° (32 langkah searah) berwarna token outline tema', () => {
    const shadow = String(treatmentCss(input('poster-shadow')).css.textShadow).split(', ');
    expect(shadow).toHaveLength(32);
    expect(shadow[0]).toBe('0.0125em 0.0125em 0 #2B2350');
    expect(shadow[31]).toBe('0.4em 0.4em 0 #2B2350');
    for (const s of shadow) { const [x, y] = s.split(' '); expect(x).toBe(y); }
  });

  it('neon-tube: inti hampir putih, cahaya berwarna berlapis (bloom), dan kedip halus ≤ ±6% pada laju aman', () => {
    expect(NEON_FLICKER_HZ).toBeLessThan(3);
    const o = treatmentCss(input('neon-tube', { color: '#FF2BD6' }));
    expect(String(o.css.color)).toMatch(/^#F[0-9A-F]{5}$/);
    expect(String(o.css.textShadow).match(/#FF2BD6/g)).toHaveLength(3);
    let min = 1;
    for (let f = 0; f < 600; f += 1) {
      const v = treatmentCss(input('neon-tube', { frame: f })).opacity!;
      min = Math.min(min, v);
      expect(v).toBeGreaterThanOrEqual(0.94);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(min).toBeLessThan(1);
    expect(treatmentCss(input('neon-tube', { kind: 'inline' })).opacity).toBeUndefined();
  });

  it('clean-bold: tanpa efek, hanya tebal; handwritten: write-on kiri → kanan lalu bersih', () => {
    expect(treatmentCss(input('clean-bold')).css).toEqual({ fontWeight: 700 });
    expect(writeOnProgress(0, 0, 40)).toBeCloseTo(0, 12);
    expect(writeOnProgress(40, 0, 40)).toBe(1);
    expect(writeOnProgress(20, 0, 40)).toBeCloseTo(0.5, 6);
    expect(treatmentCss(input('handwritten', { frame: 0 })).css.clipPath).toBe('inset(-12% 100% -12% 0)');
    expect(treatmentCss(input('handwritten', { frame: 10, enterDuration: 40 })).css.clipPath).toMatch(/^inset\(-12% [\d.]+% -12% 0\)$/);
    expect(treatmentCss(input('handwritten', { frame: 100 })).css).toEqual({});
    expect(treatmentCss(input('handwritten', { frame: 0, enterDuration: undefined })).css.clipPath).toBe('inset(-12% 100% -12% 0)');
  });

  it('label-tag: teks di atas pita kertas dengan tinta sendiri, miring ≤ 4°', () => {
    const { css } = treatmentCss(input('label-tag'));
    expect(css).toMatchObject({ display: 'inline-block', backgroundColor: '#FFF6E0', color: '#2B2350' });
    expect(Math.abs(Number.parseFloat(String(css.rotate)))).toBeLessThanOrEqual(4);
  });
});

describe('TextView dengan treatment dan emphasisStyle', () => {
  it('treatment diterapkan ke blok teks dan ditandai data-gk-treatment', () => {
    const html = render(headline({ treatment: 'poster-shadow' }), 10);
    expect(html).toContain('data-gk-treatment="poster-shadow"');
    expect(blockStyle(html)).toContain('text-shadow:0.0125em 0.0125em 0 #2B2350');
    expect(render(headline(), 10)).not.toContain('data-gk-treatment');
  });

  it('stroke dan shadow eksplisit milik pengguna MENANG atas treatment', () => {
    const el = headline({ treatment: 'chunky-sticker', style: { font: '$display', size: 100, weight: 700, color: '$ink', align: 'center', stroke: { color: '#FF0000', width: 6 }, shadow: { color: '#00FF00', blur: 2, offsetX: 3, offsetY: 4 } } });
    const style = blockStyle(render(el, 10));
    expect(style).toContain('-webkit-text-stroke:6px #FF0000');
    expect(style).toContain('text-shadow:3px 4px 2px #00FF00');
  });

  it('==kata== tanpa emphasisStyle = penanda biasa (latar aksen); dengan emphasisStyle = diperbesar + treatment, tanpa latar', () => {
    const plain = render(headline(), 10);
    expect(plain).toMatch(/<span style="[^"]*background-color:#FF9A52[^"]*">HILANG<\/span>/);
    const em = render(headline({ emphasisStyle: { scale: 1.8, treatment: 'gold-metal' } }), 10);
    const span = /<span style="([^"]*)">HILANG<\/span>/.exec(em)?.[1] ?? '';
    for (const part of ['font-size:1.8em', 'display:inline-block', 'background-clip:text', '-webkit-text-fill-color:transparent']) expect(span, part).toContain(part);
    expect(em).not.toContain('background-color:#FF9A52');
    expect(em).toContain('Kerajaan yang namanya');
  });

  it('chunky-sticker + inline poster-shadow mereset stroke warisan, memakai highlightColor, dan membatasi panjang bayangan', () => {
    const html = render(headline({ treatment: 'chunky-sticker', emphasisStyle: { scale: 1.5, treatment: 'poster-shadow' } }), 10);
    const span = /<span style="([^"]*)">HILANG<\/span>/.exec(html)?.[1] ?? '';
    expect(span).toContain('-webkit-text-stroke:0px transparent');
    expect(span).toContain('color:#FF9A52');
    expect(span).toContain('margin-inline:0.06em');
    const inlineShadow = String(treatmentCss(input('poster-shadow', { kind: 'inline' })).css.textShadow).split(', ');
    expect(inlineShadow).toHaveLength(8);
    expect(inlineShadow.at(-1)).toBe('0.12em 0.12em 0 #2B2350');
  });

  it('ink-serif + kata kunci gold-metal: kata emas tidak mewarisi bayangan gelap blok (tidak jadi gumpalan)', () => {
    const html = render(headline({ treatment: 'ink-serif', emphasisStyle: { scale: 1.3, treatment: 'gold-metal' } }), 10);
    expect(blockStyle(html)).toContain('text-shadow:0 0 0.025em rgba(30,20,10');
    const span = /<span style="([^"]*)">HILANG<\/span>/.exec(html)?.[1] ?? '';
    expect(span).toContain('-webkit-text-fill-color:transparent');
    expect(span).toContain('text-shadow:none');
  });

  it('shimmer kata kunci emas hanya selama jendela sapuan; sesudahnya markup identik dengan sebelum', () => {
    const el = headline({ emphasisStyle: { scale: 2, treatment: 'gold-metal' }, enter: { preset: 'fade', duration: 20 } });
    const before = render(el, 5);
    const during = render(el, 20 + SHIMMER_DELAY + 18);
    const after = render(el, 150);
    expect(during).toContain('rgba(255,255,255,0.9)');
    expect(before).not.toContain('rgba(255,255,255,0.9)');
    expect(after).not.toContain('rgba(255,255,255,0.9)');
    expect(after.replace(/opacity:[\d.]+/g, '')).toBe(before.replace(/opacity:[\d.]+/g, ''));
  });

  it('treatment pada teks yang terungkap huruf-demi-huruf tetap diterapkan di kontainer', () => {
    const html = render(headline({ treatment: 'neon-tube', enter: { preset: 'typewriter', duration: 30 } }), 10);
    expect(html).toContain('data-gk-treatment="neon-tube"');
    expect(html).toContain('text-shadow:0 0 0.04em #FFFFFF');
  });

  it('deterministik per frame untuk semua treatment', () => {
    for (const t of TEXT_TREATMENTS) {
      expect(render(headline({ treatment: t }), 41)).toBe(render(headline({ treatment: t }), 41));
    }
  });
});
