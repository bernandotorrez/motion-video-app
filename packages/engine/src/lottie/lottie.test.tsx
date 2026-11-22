// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SceneElementData } from '@gerak/scene-spec';
import { ReadinessProvider } from '../readiness/react';
import { ReadinessRegistry } from '../readiness/registry';
import { ElementView } from '../elements/ElementView';
import { createStageContext, StageProvider, type StageOptions } from '../stage/context';
import { applyColorMap, lottieFrame, normalizeColor } from './LottieView';

const player = vi.hoisted(() => {
  const anim = { frameRate: 24, totalFrames: 90, goToAndStop: vi.fn(), destroy: vi.fn() };
  const loadAnimation = vi.fn((opts: { container: HTMLElement }) => {
    opts.container.innerHTML = '<svg><path id="p" fill="rgb(255, 0, 0)"/><path id="q" fill="#0000FF" stroke="rgb(255,0,0)"/></svg>';
    return anim;
  });
  return { anim, loadAnimation };
});
vi.mock('lottie-web/build/player/lottie_light', () => ({ default: { loadAnimation: player.loadAnimation } }));

const lottie = (extra: Record<string, unknown> = {}): SceneElementData =>
  ({ id: 'lo', type: 'lottie', name: 'Ombak', from: 10, transform: { x: 0, y: 0 }, libraryId: 'kids/waves', ...extra }) as unknown as SceneElementData;

function mount(el: SceneElementData, frame: number, registry = new ReadinessRegistry(), options: Partial<StageOptions> = {}) {
  const warnings: string[] = [];
  const stage = createStageContext({
    width: 1000, height: 1000, fps: 30, seed: 1, theme: { colors: { accent: '#00FF00' }, fonts: {} },
    assetUrl: (id) => (id === 'kids/waves' ? 'gerak-asset://theme/waves.json' : undefined),
    reportWarning: (m) => warnings.push(m), ...options,
  });
  const tree = (f: number) => (
    <StageProvider value={stage}>
      <ReadinessProvider registry={registry}><ElementView el={el} frame={f} sceneDuration={120} /></ReadinessProvider>
    </StageProvider>
  );
  const r = render(tree(frame));
  return { ...r, warnings, registry, rerenderAt: (f: number) => r.rerender(tree(f)) };
}

beforeEach(() => {
  player.anim.goToAndStop.mockClear();
  player.anim.destroy.mockClear();
  player.loadAnimation.mockClear();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ fr: 24, op: 90, layers: [] }) })));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('fungsi bantu', () => {
  it('normalizeColor: rgb, hex pendek, dan hex penuh', () => {
    expect(normalizeColor('rgb(255, 0, 0)')).toBe('#ff0000');
    expect(normalizeColor('rgba(0,128,255,0.5)')).toBe('#0080ff');
    expect(normalizeColor('#F0A')).toBe('#ff00aa');
    expect(normalizeColor('#AABBCC')).toBe('#aabbcc');
    expect(normalizeColor('none')).toBeUndefined();
    expect(normalizeColor('url(#grad)')).toBeUndefined();
  });

  it('lottieFrame: kecepatan, perbedaan fps, loop, dan jepit', () => {
    expect(lottieFrame(40, 10, 1, 30, 30, 90, false)).toBe(30);
    expect(lottieFrame(40, 10, 1, 30, 24, 90, false)).toBeCloseTo(24); // 30 frame proyek = 24 frame lottie
    expect(lottieFrame(40, 10, 2, 30, 30, 90, false)).toBe(60);
    expect(lottieFrame(500, 10, 1, 30, 30, 90, false)).toBe(89); // dijepit ke frame terakhir
    expect(lottieFrame(500, 10, 1, 30, 30, 90, true)).toBe(490 % 90); // loop
    expect(lottieFrame(5, 10, 1, 30, 30, 90, true)).toBe(0); // sebelum from
    expect(lottieFrame(5, 0, 1, 30, 30, 1, true)).toBe(0); // animasi 1 frame
  });

  it('applyColorMap mengganti fill dan stroke, idempoten, dan mengabaikan warna lain', () => {
    const div = document.createElement('div');
    div.innerHTML = '<svg><path fill="rgb(255,0,0)" stroke="#ff0000"/><path fill="#0000ff"/><path fill="none"/></svg>';
    const map = new Map([['#ff0000', '#00ff00']]);
    applyColorMap(div, map);
    applyColorMap(div, map);
    const [a, b, c] = div.querySelectorAll('path');
    expect(a!.getAttribute('fill')).toBe('#00ff00');
    expect(a!.getAttribute('stroke')).toBe('#00ff00');
    expect(b!.getAttribute('fill')).toBe('#0000ff');
    expect(c!.getAttribute('fill')).toBe('none');
  });
});

describe('LottieView', () => {
  it('memuat animasi (salinan datanya), terdaftar di registry sampai siap, lalu seek ke frame', async () => {
    const { registry } = mount(lottie(), 40);
    expect(registry.pending).toEqual(['lottie:gerak-asset://theme/waves.json']);
    await registry.waitUntilReady();
    expect(player.loadAnimation).toHaveBeenCalledTimes(1);
    const opts = player.loadAnimation.mock.calls[0]![0] as unknown as Record<string, unknown>;
    expect(opts).toMatchObject({ renderer: 'svg', loop: false, autoplay: false, animationData: { fr: 24, op: 90 } });
    // frame lokal 40, from 10 → 30 frame proyek (30 fps) = 24 frame lottie (24 fps)
    expect(player.anim.goToAndStop).toHaveBeenLastCalledWith(24, true);
  });

  it('seek ulang di setiap frame dan menghormati speed/loop', async () => {
    const { registry, rerenderAt } = mount(lottie({ speed: 2, loop: true }), 40);
    await registry.waitUntilReady();
    rerenderAt(70);
    // (70-10)=60 × speed 2 × (24/30) = 96 → loop modulo 90 = 6
    const last = player.anim.goToAndStop.mock.calls.at(-1)!;
    expect(last[0]).toBeCloseTo(6, 6);
    expect(last[1]).toBe(true);
    expect(player.loadAnimation).toHaveBeenCalledTimes(1); // tidak memuat ulang
  });

  it('colorMap diterapkan setelah seek, dengan token tema diresolusi', async () => {
    const { registry, container } = mount(lottie({ colorMap: [{ from: '#FF0000', to: '$accent' }] }), 40);
    await registry.waitUntilReady();
    expect(container.querySelector('#p')!.getAttribute('fill')).toBe('#00FF00');
    expect(container.querySelector('#q')!.getAttribute('stroke')).toBe('#00FF00');
    expect(container.querySelector('#q')!.getAttribute('fill')).toBe('#0000FF');
  });

  it('dilepas: animasi dihancurkan dan registry dibersihkan', async () => {
    const { registry, unmount } = mount(lottie(), 40);
    await registry.waitUntilReady();
    unmount();
    expect(player.anim.destroy).toHaveBeenCalledTimes(1);
    expect(registry.isReady).toBe(true);
  });

  it('gagal memuat berkas: peringatan dilaporkan dan registry tetap selesai (render tidak menggantung)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })));
    const { registry, warnings } = mount(lottie({ libraryId: 'kids/waves' }), 40, new ReadinessRegistry(), {
      assetUrl: () => 'gerak-asset://theme/rusak.json',
    });
    await registry.waitUntilReady();
    expect(warnings.join(' ')).toContain('Lottie gagal dimuat');
    expect(warnings.join(' ')).toContain('HTTP 404');
    expect(player.loadAnimation).not.toHaveBeenCalled();
  });

  it('aset tidak ditemukan → peringatan dan kotak penanda di preview', () => {
    const { container, warnings } = mount(lottie({ libraryId: 'tidak/ada' }), 40);
    expect(warnings.join(' ')).toContain('tidak/ada');
    expect(container.querySelector('[data-gk-missing]')).not.toBeNull();
    expect(player.loadAnimation).not.toHaveBeenCalled();
  });

  it('ukuran default 300 unit bila width/height tidak diberikan', () => {
    const { container } = mount(lottie(), 40);
    const box = container.querySelector<HTMLElement>('[data-gk-lottie]')!;
    expect(box.style.width).toBe('300px');
    expect(box.style.height).toBe('300px');
  });
});
