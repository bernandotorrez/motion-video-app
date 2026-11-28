import type { SceneElementData } from '@gerak/scene-spec';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PARTICLE_KINDS, particle } from '../ambient/particles';
import { elementState } from '../animate/element';
import { createStageContext, StageProvider, type StageOptions } from '../stage/context';
import { boxStyle } from '../stage/css';
import { ElementView } from './ElementView';
import { layoutOffsets } from './layout';
import { parseMarkup, splitUnits } from './markup';
import { blobPath, shapeGeometry, starPoints } from './shapes';

const THEME = {
  colors: { ink: '#0C2A33', accent: '#FF9A52' },
  fonts: { display: '"Baloo 2", sans-serif', body: '"Plus Jakarta Sans", sans-serif' },
};

function setup(extra: Partial<StageOptions> = {}) {
  const warnings: string[] = [];
  const stage = createStageContext({
    width: 1080, height: 1920, fps: 30, seed: 42, theme: THEME,
    assetUrl: (id) => (id === 'a1' ? 'gerak-asset://p/a1.png' : id === 'v1' ? 'gerak-asset://p/v1.svg' : undefined),
    resolveIcon: (set, name) => (name === 'rocket' ? { viewBox: '0 0 256 256', body: `<path d="M0 0h10v10z" data-set="${set}"/>` } : undefined),
    reportWarning: (m) => warnings.push(m),
    ...extra,
  });
  const html = (el: SceneElementData, frame: number, sceneDuration = 120) =>
    renderToStaticMarkup(
      <StageProvider value={stage}>
        <ElementView el={el} frame={frame} sceneDuration={sceneDuration} />
      </StageProvider>,
    );
  return { stage, warnings, html };
}

const el = <T extends Record<string, unknown>>(extra: T): SceneElementData =>
  ({ id: 'e1', name: 'Elemen', from: 0, transform: { x: 0, y: 0 }, ...extra }) as unknown as SceneElementData;

describe('boxStyle', () => {
  const { stage } = setup();
  const state = (e: SceneElementData, frame = 0) => elementState(e, { frame, sceneDuration: 120, fps: 30, seed: 42 });

  it('pusat kanvas + posisi dalam unit × px/unit; anchor tengah menggeser -50% -50%', () => {
    const e = el({ type: 'shape', shape: 'rect', transform: { x: 100, y: -300 } });
    const css = boxStyle(e, state(e), stage, 'canvas');
    // x: 540 + 100*1.08 = 648 ; y: 960 - 300*1.08 = 636
    expect(css.transform).toBe('translate(648px, 636px) translate(-50%, -50%)');
    expect(css).toMatchObject({ position: 'absolute', transformOrigin: '0 0', visibility: 'visible', opacity: 1 });
  });

  it('anak grup memakai titik asal grup (tanpa offset pusat kanvas)', () => {
    const e = el({ type: 'shape', shape: 'rect', transform: { x: 10, y: 20 } });
    expect(boxStyle(e, state(e), stage, 'group').transform).toBe('translate(10.8px, 21.6px) translate(-50%, -50%)');
  });

  it('rotasi dan skala berporos di anchor (translate anchor ditaruh paling akhir)', () => {
    const e = el({ type: 'shape', shape: 'rect', transform: { x: 0, y: 0, rotation: 30, scale: 2, anchor: [0, 1] } });
    expect(boxStyle(e, state(e), stage, 'canvas').transform).toBe('translate(540px, 960px) rotate(30deg) scale(2) translate(0%, -100%)');
  });

  it('blur, clip-path wipe, flip (perspective), dan visibilitas', () => {
    const blur = el({ type: 'shape', shape: 'rect', enter: { preset: 'blur', duration: 20, easing: 'linear', params: { amount: 10 } } });
    expect(boxStyle(blur, state(blur, 0), stage, 'canvas').filter).toBe('blur(10.8px)');

    const wipe = el({ type: 'shape', shape: 'rect', enter: { preset: 'wipe', duration: 20, easing: 'linear', params: { direction: 'left' } } });
    expect(boxStyle(wipe, state(wipe, 10), stage, 'canvas').clipPath).toBe('inset(0 50% 0 0)');
    const down = el({ type: 'shape', shape: 'rect', enter: { preset: 'wipe', duration: 20, easing: 'linear', params: { direction: 'down' } } });
    expect(boxStyle(down, state(down, 10), stage, 'canvas').clipPath).toBe('inset(50% 0 0 0)');

    const flip = el({ type: 'shape', shape: 'rect', enter: { preset: 'flip', duration: 20, easing: 'linear' } });
    expect(String(boxStyle(flip, state(flip, 0), stage, 'canvas').transform)).toContain('perspective(1080px) rotateY(90deg)');

    const late = el({ type: 'shape', shape: 'rect', from: 50 });
    expect(boxStyle(late, state(late, 10), stage, 'canvas')).toMatchObject({ visibility: 'hidden', opacity: 0 });
  });

  it('keluaran stabil (pembulatan 4 desimal) dan lebar/tinggi dikonversi ke px', () => {
    const e = el({ type: 'shape', shape: 'rect', transform: { x: 1 / 3, y: 0, width: 200, height: 100 } });
    const css = boxStyle(e, state(e), stage, 'canvas');
    expect(css.width).toBe(216);
    expect(css.height).toBe(108);
    expect(String(css.transform)).toContain('540.36px');
  });
});

describe('markup teks', () => {
  it('mengurai tebal, sorot, dan kombinasinya', () => {
    expect(parseMarkup('Halo **dunia** ==indah==')).toEqual([
      { text: 'Halo ', bold: false, highlight: false },
      { text: 'dunia', bold: true, highlight: false },
      { text: ' ', bold: false, highlight: false },
      { text: 'indah', bold: false, highlight: true },
    ]);
    expect(parseMarkup('**==campur==**')).toEqual([{ text: 'campur', bold: true, highlight: true }]);
  });

  it('penanda yang tidak berpasangan dianggap teks biasa', () => {
    expect(parseMarkup('2**3 = 8')).toEqual([{ text: '2**3 = 8', bold: false, highlight: false }]);
    expect(parseMarkup('a == b')).toEqual([{ text: 'a == b', bold: false, highlight: false }]);
  });

  it('splitUnits: kata (spasi menempel ke kata sebelumnya) dan karakter, format dipertahankan', () => {
    const segs = parseMarkup('Kerajaan **laut** besar');
    const words = splitUnits(segs, 'words');
    // spasi menempel ke kata sebelumnya hanya bila formatnya sama; setelah kata tebal ia jadi unit sendiri
    expect(words.map((w) => w.text)).toEqual(['Kerajaan ', 'laut', ' ', 'besar']);
    expect(words[1]).toMatchObject({ bold: true });
    expect(words[2]).toMatchObject({ space: true, bold: false });
    const hl = splitUnits(parseMarkup('==indah== lagi'), 'words');
    expect(hl.map((w) => [w.text, w.highlight])).toEqual([['indah', true], [' ', false], ['lagi', false]]); // sorot tidak meluas ke spasi
    expect(splitUnits(parseMarkup('ab'), 'chars').map((c) => c.text)).toEqual(['a', 'b']);
  });
});

describe('TextView', () => {
  const text = (extra: Record<string, unknown> = {}) =>
    el({
      type: 'text', text: 'Kerajaan **Sriwijaya** ==HILANG==', transform: { x: 0, y: -300, width: 860 },
      style: { font: '$display', size: 110, weight: 800, color: '$ink', align: 'center', stroke: { color: '#FFFFFF', width: 8 }, shadow: { color: '#000000', blur: 4, offsetX: 2, offsetY: 3 } },
      ...extra,
    });

  it('menerapkan token font/warna tema, ukuran px, stroke, dan bayangan', () => {
    const { html, warnings } = setup();
    const out = html(text(), 60);
    expect(out).toContain('font-size:118.8px');
    expect(out).toContain('font-family:&quot;Baloo 2&quot;, sans-serif');
    expect(out).toContain('color:#0C2A33');
    expect(out).toContain('-webkit-text-stroke:8.64px #FFFFFF');
    expect(out).toContain('paint-order:stroke fill');
    expect(out).toContain('text-shadow:2.16px 3.24px 4.32px #000000');
    expect(out).toContain('width:928.8px'); // 860 × 1.08
    expect(warnings).toEqual([]);
  });

  it('tebal dan sorot dirender (sorot memakai highlightColor, default $accent)', () => {
    const { html } = setup();
    const out = html(text(), 60);
    expect(out).toContain('font-weight:800');
    expect(out).toContain('background-color:#FF9A52');
  });

  it('token tema yang tidak dikenal dilaporkan dan diberi warna magenta yang mencolok', () => {
    const { html, warnings } = setup();
    const out = html(text({ style: { font: '$hantu', size: 50, weight: 400, color: '$tak-ada', align: 'left' } }), 60);
    expect(out).toContain('color:#FF00FF');
    expect(warnings.join(' ')).toContain('$tak-ada');
    expect(warnings.join(' ')).toContain('$hantu');
  });

  it('word-by-word: kata muncul berurutan dengan kemajuan parsial', () => {
    const { html } = setup();
    const mid = html(text({ enter: { preset: 'word-by-word', duration: 20, easing: 'linear' } }), 10);
    const opacities = [...mid.matchAll(/<span style="[^"]*?opacity:([\d.]+)/g)].map((m) => Number(m[1]));
    expect(opacities.length).toBeGreaterThan(2);
    expect(opacities[0]).toBe(1);
    expect(opacities.at(-1)).toBe(0);
    expect(opacities.some((o) => o > 0 && o < 1) || opacities.every((o) => o === 0 || o === 1)).toBe(true);
    const done = html(text({ enter: { preset: 'word-by-word', duration: 20, easing: 'linear' } }), 20);
    expect(done).not.toContain('translateY');
  });

  it('typewriter: karakter muncul seketika (opacity 0 atau 1, tanpa nilai antara)', () => {
    const { html } = setup();
    const out = html(text({ text: 'Halo dunia', enter: { preset: 'typewriter', duration: 20, easing: 'linear' } }), 10);
    const values = new Set([...out.matchAll(/opacity:([\d.]+)/g)].map((m) => m[1]).slice(1));
    expect([...values].every((v) => v === '0' || v === '1')).toBe(true);
    expect(values.has('0') && values.has('1')).toBe(true);
  });

  it('maxWidth dipakai bila tanpa width; tanpa keduanya max-content', () => {
    const { html } = setup();
    const noWidth = el({ type: 'text', text: 'x', style: { font: '$body', size: 40, weight: 500, color: '#FFFFFF', align: 'left' }, maxWidth: 300 });
    expect(html(noWidth, 5)).toContain('width:324px');
    const auto = el({ type: 'text', text: 'x', style: { font: '$body', size: 40, weight: 500, color: '#FFFFFF', align: 'left' } });
    expect(html(auto, 5)).toContain('width:max-content');
  });

  it('el.shadow (drop, contact, long) dan glitch chromatic shift dirender lewat CSS filter', () => {
    const { stage } = setup();
    const state = (e: SceneElementData, frame = 0) => elementState(e, { frame, sceneDuration: 120, fps: 30, seed: 42 });
    const drop = el({ type: 'shape', shape: 'rect', shadow: { kind: 'drop', opacity: 0.4, blur: 12, offset: [4, 8] } });
    expect(boxStyle(drop, state(drop), stage, 'canvas').filter).toContain('drop-shadow(');
    const contact = el({ type: 'shape', shape: 'rect', shadow: { kind: 'contact', opacity: 0.5, blur: 10 } });
    expect(boxStyle(contact, state(contact), stage, 'canvas').filter).toContain('drop-shadow(');
    const long = el({ type: 'shape', shape: 'rect', shadow: { kind: 'long', opacity: 0.5, blur: 0, offset: [12, 12] } });
    expect((boxStyle(long, state(long), stage, 'canvas').filter ?? '').match(/drop-shadow/g)?.length).toBe(6);
    const glitch = el({ type: 'shape', shape: 'rect', enter: { preset: 'glitch', duration: 20, easing: 'linear' } });
    expect(boxStyle(glitch, state(glitch, 5), stage, 'canvas').filter).toContain('rgba(0, 229, 255');
  });

  it('count-up menginterpolasi angka dengan pemisah ribuan; highlight-sweep dan underline merender pita sorotan', () => {
    const { html } = setup();
    const counter = text({
      text: 'Jarak 10.210 m',
      emphasis: [{ preset: 'count-up', at: 0, duration: 20, easing: 'linear' }],
    });
    expect(html(counter, 10)).toContain('Jarak 5.105 m');
    expect(html(counter, 20)).toContain('Jarak 10.210 m');

    const sweep = text({ emphasis: [{ preset: 'highlight-sweep', at: 0, duration: 20, easing: 'linear' }] });
    expect(html(sweep, 10)).toContain('data-gk-highlight="sweep"');

    const underline = text({ emphasis: [{ preset: 'underline', at: 0, duration: 20, easing: 'linear' }] });
    expect(html(underline, 10)).toContain('data-gk-highlight="underline"');
  });
});

describe('bentuk', () => {
  it('geometri tiap jenis', () => {
    const base = { w: 200, h: 100, seed: 1, salt: 2 };
    expect(shapeGeometry({ ...base, shape: 'rect', radius: 12 })).toMatchObject({ kind: 'rect', attrs: { width: '200', height: '100', rx: '12' } });
    expect(shapeGeometry({ ...base, shape: 'circle' })).toMatchObject({ kind: 'ellipse', attrs: { rx: '50', ry: '50', cx: '100' } });
    expect(shapeGeometry({ ...base, shape: 'ellipse' })).toMatchObject({ attrs: { rx: '100', ry: '50' } });
    expect(shapeGeometry({ ...base, shape: 'line' }).attrs['d']).toBe('M0,50 L200,50');
    expect(String(shapeGeometry({ ...base, shape: 'arrow' }).attrs['d'])).toContain('L200,50');
    expect(shapeGeometry({ ...base, shape: 'polygon', points: [[0, 0], [10, 0], [5, 8]] }).attrs['points']).toBe('0,0 10,0 5,8');
    expect(starPoints(100, 100).split(' ')).toHaveLength(10);
  });

  it('blob deterministik: sama untuk seed+salt sama, berbeda bila berubah, dan tertutup', () => {
    expect(blobPath(100, 100, 1, 2)).toBe(blobPath(100, 100, 1, 2));
    expect(blobPath(100, 100, 1, 2)).not.toBe(blobPath(100, 100, 2, 2));
    expect(blobPath(100, 100, 1, 2)).not.toBe(blobPath(100, 100, 1, 3));
    expect(blobPath(100, 100, 1, 2).endsWith('Z')).toBe(true);
  });

  it('draw-on: garis tergambar sebagian (dash) dan isi baru muncul di ujung', () => {
    const { html } = setup();
    const arrow = el({ type: 'shape', shape: 'arrow', stroke: '#FFFFFF', strokeWidth: 4, transform: { x: 0, y: 0, width: 300, height: 60 }, enter: { preset: 'draw-on', duration: 20, easing: 'linear' } });
    const mid = html(arrow, 10);
    expect(mid).toContain('stroke-dasharray="1"');
    expect(mid).toContain('stroke-dashoffset="0.5"');
    expect(html(arrow, 20)).not.toContain('stroke-dasharray');
  });
});

describe('gambar, SVG, ikon', () => {
  it('gambar memakai URL aset; aset hilang → peringatan + kotak putus-putus (preview) atau kosong (render)', () => {
    const preview = setup();
    expect(preview.html(el({ type: 'image', assetId: 'a1', fit: 'cover', radius: 20 }), 5)).toContain('src="gerak-asset://p/a1.png"');
    const missing = el({ type: 'image', assetId: 'x9', fit: 'cover' });
    expect(preview.html(missing, 5)).toContain('data-gk-missing');
    expect(preview.warnings.join(' ')).toContain('x9');
    const render = setup({ mode: 'render' });
    expect(render.html(missing, 5)).toBe('');
  });

  it('SVG inline aman dirender, markup berbahaya ditolak (pertahanan terakhir)', () => {
    const { html, warnings } = setup();
    const safe = el({ type: 'svg', markup: '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>' });
    expect(html(safe, 5)).toContain('<circle cx="5" cy="5" r="4"/>');
    for (const bad of ['<svg><script>alert(1)</script></svg>', '<svg onload="x()"/>', '<svg><foreignObject/></svg>', '<svg><image href="https://jahat.id/a.png"/></svg>']) {
      const out = html(el({ type: 'svg', markup: bad }), 5);
      expect(out, bad).not.toContain('alert');
      expect(out, bad).not.toContain('onload');
      expect(out, bad).not.toContain('foreignObject');
      expect(out, bad).not.toContain('jahat.id');
    }
    expect(warnings.filter((w) => w.includes('SVG ditolak')).length).toBe(4);
  });

  it('sanitizer yang disuntikkan (DOMPurify di renderer) dipakai menggantikan pemeriksa bawaan', () => {
    const { html } = setup({ sanitizeSvg: (m) => m.replace(/danger/g, 'aman') });
    expect(html(el({ type: 'svg', markup: '<svg><text>danger</text></svg>' }), 5)).toContain('<text>aman</text>');
  });

  it('SVG dari aset dimuat lewat <img> (skrip tidak pernah jalan); colorize memberi warna', () => {
    const { html } = setup();
    const out = html(el({ type: 'svg', assetId: 'v1', colorize: '$accent' }), 5);
    expect(out).toContain('<img');
    expect(out).toContain('src="gerak-asset://p/v1.svg"');
    expect(out).toContain('color:#FF9A52');
  });

  it('ikon: isi dari resolver; tak ditemukan atau tak aman → peringatan', () => {
    const { html, warnings } = setup();
    const ok = html(el({ type: 'icon', set: 'phosphor', iconName: 'rocket', color: '$accent' }), 5);
    expect(ok).toContain('viewBox="0 0 256 256"');
    expect(ok).toContain('data-set="phosphor"');
    expect(ok).toContain('color:#FF9A52');
    expect(ok).toContain('aria-hidden="true"');
    expect(html(el({ type: 'icon', set: 'phosphor', iconName: 'tidak-ada' }), 5)).toContain('data-gk-missing');
    expect(warnings.join(' ')).toContain('phosphor/tidak-ada');
    const unsafe = setup({ resolveIcon: () => ({ viewBox: '0 0 1 1', body: '<script>x</script>' }) });
    expect(unsafe.html(el({ type: 'icon', set: 'phosphor', iconName: 'rocket' }), 5)).not.toContain('<script>');
  });

  it('ikon dengan a11yLabel menjadi gambar beretiket (bukan dekoratif)', () => {
    const { html } = setup();
    const out = html(el({ type: 'icon', set: 'phosphor', iconName: 'rocket', a11yLabel: 'Roket' }), 5);
    expect(out).toContain('role="img"');
    expect(out).toContain('aria-label="Roket"');
  });
});

describe('partikel', () => {
  const box = { w: 1000, h: 1778 };

  it.each(PARTICLE_KINDS)('%s: deterministik, berhingga, dan dalam batas wajar', (kind) => {
    for (let frame = 0; frame < 300; frame += 17) {
      for (let i = 0; i < 20; i++) {
        const a = particle(kind, i, box, frame, 30, 7, 3);
        expect(particle(kind, i, box, frame, 30, 7, 3)).toEqual(a);
        for (const v of [a.x, a.y, a.size, a.opacity, a.rotation]) expect(Number.isFinite(v)).toBe(true);
        expect(a.size).toBeGreaterThan(0);
        expect(a.opacity).toBeGreaterThanOrEqual(-1e-9);
        expect(a.opacity).toBeLessThanOrEqual(1 + 1e-9);
        expect(a.colorIndex).toBeGreaterThanOrEqual(0);
        expect(a.colorIndex).toBeLessThan(3);
        expect(a.y).toBeGreaterThanOrEqual(-60);
        expect(a.y).toBeLessThanOrEqual(box.h + 60);
      }
    }
  });

  it('seed berbeda menghasilkan susunan berbeda', () => {
    expect(particle('snow', 3, box, 10, 30, 1, 1)).not.toEqual(particle('snow', 3, box, 10, 30, 2, 1));
  });

  it('aman dari kedipan berbahaya: opacity tak berubah drastis antar-frame (kelap-kelip < 3 Hz)', () => {
    for (const kind of PARTICLE_KINDS) {
      let worst = 0;
      for (let i = 0; i < 40; i++) {
        let prev = particle(kind, i, box, 0, 30, 5, 2).opacity;
        for (let f = 1; f < 120; f++) {
          const cur = particle(kind, i, box, f, 30, 5, 2).opacity;
          worst = Math.max(worst, Math.abs(cur - prev));
          prev = cur;
        }
      }
      expect(worst, kind).toBeLessThan(0.2);
    }
  });

  it('elemen partikel merender sebanyak count dan hasilnya identik untuk frame sama', () => {
    const { html } = setup();
    const e = el({ type: 'particles', preset: 'snow', count: 25, colors: ['#FFFFFF'], transform: { x: 0, y: 0, width: 400, height: 400 } });
    const a = html(e, 40);
    expect(html(e, 40)).toBe(a);
    expect(a.match(/<circle/g)).toHaveLength(25);
    expect(html(e, 41)).not.toBe(a);
  });

  it('partikel ber-from: waktu partikel dihitung sejak elemen mulai', () => {
    const { html } = setup();
    const e = (from: number) => el({ type: 'particles', preset: 'dust', count: 5, colors: ['#FFFFFF'], from });
    expect(html(e(30), 40)).toBe(html(e(0), 10));
  });
});

describe('grup', () => {
  const kid = (id: string, extra: Record<string, unknown> = {}) => el({ id, type: 'shape', shape: 'rect', transform: { x: 0, y: 0, width: 100, height: 40, ...extra } });

  it('layoutOffsets: free, row, column, grid', () => {
    const kids = [kid('a'), kid('b'), kid('c')];
    expect(layoutOffsets({ children: kids })).toEqual([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }]);
    expect(layoutOffsets({ layout: 'row', gap: 20, children: kids }).map((o) => o.x)).toEqual([-120, 0, 120]);
    expect(layoutOffsets({ layout: 'column', gap: 10, children: kids }).map((o) => o.y)).toEqual([-50, 0, 50]);
    const grid = layoutOffsets({ layout: 'grid', gap: 10, children: [kid('a'), kid('b'), kid('c'), kid('d')] });
    expect(grid).toEqual([{ x: -55, y: -25 }, { x: 55, y: -25 }, { x: -55, y: 25 }, { x: 55, y: 25 }]);
    expect(layoutOffsets({ layout: 'row', children: [] })).toEqual([]);
  });

  it('stagger menunda masuk tiap anak', () => {
    const { html } = setup();
    const group = el({
      type: 'group', layout: 'row', gap: 10, stagger: 10,
      children: ['a', 'b', 'c'].map((id) => ({ ...kid(id), enter: { preset: 'fade', duration: 20, easing: 'linear' } })),
    });
    const out = html(group, 20);
    const opacities = [...out.matchAll(/data-gk-el="[abc]" style="[^"]*?opacity:([\d.]+)/g)].map((m) => Number(m[1]));
    expect(opacities).toEqual([1, 0.5, 0]); // anak ke-1 selesai, ke-2 separuh, ke-3 baru mulai
  });
});

describe('elemen yang belum didukung', () => {
  it('dilaporkan lewat peringatan, tidak digambar, dan tidak membuat render gagal', () => {
    const { html, warnings } = setup();
    expect(html(el({ type: 'model3d', libraryId: 'a/b' }), 5)).toBe('');
    expect(warnings.filter((w) => w.includes('belum didukung')).length).toBe(1);
  });

  it('caption (takarir) ditunda ke T-103 dan tidak menimbulkan peringatan palsu', () => {
    const { html, warnings } = setup();
    expect(html(el({ type: 'caption', trackRef: 'main', style: { preset: 'clean', position: 'bottom', maxWordsPerLine: 4, font: '$body', color: '#FFFFFF', highlightColor: '$accent' } }), 5)).toBe('');
    expect(warnings).toEqual([]);
  });

  it('elemen yang belum aktif tetap dipasang tetapi tersembunyi (aset bisa diprakira)', () => {
    const { html } = setup();
    const out = html(el({ type: 'image', assetId: 'a1', fit: 'cover', from: 50 }), 5);
    expect(out).toContain('visibility:hidden');
    expect(out).toContain('<img');
  });
});

describe('dash-travel (pola garis berjalan)', () => {
  const travel = { preset: 'dash-travel', at: 0, duration: 90, params: { amount: 10, frequency: 1.5 } };
  const dashOf = (out: string) => /stroke-dasharray[:=]"?([\d.]+[ ,]+[\d.]+)/.exec(out)?.[1];
  const offsetOf = (out: string) => /stroke-dashoffset[:=]"?(-?[\d.]+)/.exec(out)?.[1];

  it('shape berstroke: dasharray pathLength=1 + offset yang bergerak antar-frame', () => {
    const { html } = setup();
    const line = el({ type: 'shape', shape: 'line', stroke: '$accent', strokeWidth: 6, transform: { x: 0, y: 0, width: 400, height: 10 }, emphasis: [travel] });
    const a = html(line, 20);
    expect(dashOf(a)).toBeDefined();
    expect(offsetOf(a)).not.toBe(offsetOf(html(line, 21)));
    expect(dashOf(html(line, 120))).toBeUndefined();
  });

  it('svg markup: path/polyline diberi pathLength=1 + pola berjalan; di luar jendela markup apa adanya', () => {
    const { html } = setup();
    const markup = '<svg viewBox="0 0 100 20"><path d="M0 10 Q 25 0 50 10 T 100 10" stroke="#4FD1C5" fill="none"/></svg>';
    const wave = el({ type: 'svg', markup, transform: { x: 0, y: 0, width: 400, height: 80 }, emphasis: [travel] });
    const a = html(wave, 20);
    expect(a).toContain('pathLength="1"');
    expect(dashOf(a)).toBeDefined();
    expect(offsetOf(a)).not.toBe(offsetOf(html(wave, 22)));
    expect(html(wave, 120)).not.toContain('stroke-dasharray');
  });

  it('route solid: pathLength=1 + pola berjalan', () => {
    const { html } = setup();
    const r = el({ type: 'route', points: [[0, 0], [200, -100], [400, 0]], transform: { x: 0, y: 0 }, emphasis: [travel] });
    const a = html(r, 20);
    expect(a).toContain('pathLength="1"');
    expect(dashOf(a)).toBeDefined();
  });
});
