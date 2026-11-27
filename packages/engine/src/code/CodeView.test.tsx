// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import type { SceneElementData } from '@gerak/scene-spec';
import { afterEach, describe, expect, it } from 'vitest';
import { ElementView } from '../elements/ElementView';
import { ReadinessProvider } from '../readiness/react';
import { ReadinessRegistry } from '../readiness/registry';
import { createStageContext, StageProvider } from '../stage/context';
import { codeSourceHash, type CodeDrawRequest, type CodeDrawResult, type CodeRunner } from './types';

const code = (extra: Record<string, unknown> = {}): SceneElementData =>
  ({ id: 'gel', name: 'Gelombang', type: 'code', from: 10, mode: 'svg', a11yLabel: 'Gelombang', transform: { x: 0, y: 0, width: 400, height: 200 }, source: "return '<circle r=\"4\"/>';", props: [{ name: 'color', value: '$accent' }], ...extra }) as SceneElementData;

/** Runner palsu: mencatat permintaan; hasil diselesaikan manual lewat `resolve`. */
function fakeRunner() {
  const requests: CodeDrawRequest[] = [];
  const results = new Map<string, CodeDrawResult>();
  const lasts = new Map<string, CodeDrawResult>();
  const dones = new Map<string, () => void>();
  const listeners = new Set<() => void>();
  const key = (r: Pick<CodeDrawRequest, 'elementId' | 'sourceHash' | 'frame'>) => `${r.elementId}|${r.sourceHash}|${r.frame}`;
  const runner: CodeRunner = {
    draw(req, done) {
      requests.push(req);
      const hit = results.get(key(req));
      if (hit) return hit;
      dones.set(key(req), done);
      return undefined;
    },
    peek: (req) => results.get(key(req)),
    last: (id, hash) => lasts.get(`${id}|${hash}`),
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
  const resolve = (req: CodeDrawRequest, r: CodeDrawResult) => {
    results.set(key(req), r);
    if (r.kind !== 'error') lasts.set(`${req.elementId}|${req.sourceHash}`, r);
    dones.get(key(req))?.();
    for (const l of listeners) l();
  };
  return { runner, requests, resolve, lasts };
}

function mount(el: SceneElementData, frame: number, opts: { mode?: 'preview' | 'render'; runner?: CodeRunner; registry?: ReadinessRegistry } = {}) {
  const warnings: string[] = [];
  const stage = createStageContext({
    width: 1000, height: 1000, fps: 30, seed: 1, mode: opts.mode ?? 'render', theme: { colors: { accent: '#FF9A52' }, fonts: {} },
    sanitizeSvg: (m) => m.replace('<circle', '<circle data-clean="1"'),
    ...(opts.runner ? { codeRunner: opts.runner } : {}),
    reportWarning: (m) => warnings.push(m),
  });
  const view = (f: number) => (
    <StageProvider value={stage}>
      <ReadinessProvider registry={opts.registry}>
        <ElementView el={el} frame={f} sceneDuration={120} />
      </ReadinessProvider>
    </StageProvider>
  );
  const r = render(view(frame));
  return { ...r, warnings, rerenderAt: (f: number) => r.rerender(view(f)) };
}

afterEach(cleanup);

describe('CodeView', () => {
  it('mode render: readiness tertunda sampai done, lalu menggambar svg tersanitasi; request membawa props ter-resolve dan waktu lokal', () => {
    const { runner, requests, resolve } = fakeRunner();
    const registry = new ReadinessRegistry();
    const { container } = mount(code(), 40, { runner, registry });
    expect(registry.isReady).toBe(false);
    const req = requests[0]!;
    expect(req).toMatchObject({ elementId: 'gel', mode: 'svg', frame: 30, fps: 30, props: { color: '#FF9A52' }, sourceHash: codeSourceHash("return '<circle r=\"4\"/>';") });
    expect(req.t).toBeCloseTo(1);
    expect(req.p).toBeCloseTo(30 / 110); // umur elemen = sampai akhir adegan (120 − from 10)
    expect(req.w).toBe(400);
    expect(req.h).toBe(200);
    act(() => resolve(req, { kind: 'svg', markup: '<circle r="4"/>' }));
    expect(registry.isReady).toBe(true);
    expect(container.innerHTML).toContain('data-clean="1"');
    expect(container.querySelector('[data-gk-el="gel"]')?.getAttribute('aria-label')).toBe('Gelombang');
  });

  it('preview: selama menunggu menampilkan last(); tanpa last tidak menggambar apa pun', () => {
    const { runner, requests, resolve } = fakeRunner();
    const m = mount(code(), 40, { runner, mode: 'preview' });
    expect(m.container.querySelector('svg')).toBeNull();
    act(() => resolve(requests[0]!, { kind: 'svg', markup: '<circle r="1"/>' }));
    m.rerenderAt(41); // frame baru belum ada hasil → frame lama tetap tampil
    expect(m.container.innerHTML).toContain('r="1"');
  });

  it('di luar jendela tampil → draw tidak dipanggil, tidak ada readiness tertunda', () => {
    const { runner, requests } = fakeRunner();
    const registry = new ReadinessRegistry();
    mount(code(), 5, { runner, registry });
    mount(code({ duration: 20 }), 50, { runner, registry });
    mount(code({ hidden: true }), 40, { runner, registry });
    expect(requests).toHaveLength(0);
    expect(registry.isReady).toBe(true);
  });

  it('hasil error → elemen kosong + data-gk-code-error berisi phase', () => {
    const { runner, requests, resolve } = fakeRunner();
    const { container, warnings } = mount(code(), 40, { runner });
    act(() => resolve(requests[0]!, { kind: 'error', phase: 'draw', message: 'boom' }));
    expect(container.querySelector('[data-gk-code-error="draw"]')).not.toBeNull();
    expect(warnings.join(' ')).toContain('boom');
  });

  it('tanpa codeRunner: render tidak menggambar apa pun, preview menampilkan kotak putus-putus', () => {
    expect(mount(code(), 40, { mode: 'render' }).container.querySelector('[data-gk-el]')).toBeNull();
    expect(mount(code(), 40, { mode: 'preview' }).container.querySelector('[data-gk-missing]')).not.toBeNull();
  });

  it('ukuran kanvas dijepit ke 4096 px per sisi', () => {
    const { runner, requests } = fakeRunner();
    mount(code({ transform: { x: 0, y: 0, width: 5000, height: 100 } }), 40, { runner });
    expect(requests[0]!.w).toBe(4096);
  });

  it('runner berbasis kelas (method memakai this/field privat) tidak kehilangan konteks', () => {
    class ClassRunner implements CodeRunner {
      readonly #listeners = new Set<() => void>();
      // Hasil di-cache (objek sama) seperti CodeHost: useSyncExternalStore butuh snapshot stabil.
      readonly #result = { kind: 'svg' as const, markup: '<circle r="2"/>' };
      draw() { return this.#result; }
      peek() { return this.#result; }
      last() { return undefined; }
      subscribe(l: () => void) { this.#listeners.add(l); return () => this.#listeners.delete(l); }
    }
    const { container } = mount(code(), 40, { runner: new ClassRunner() });
    expect(container.innerHTML).toContain('r="2"');
  });

  it('bitmap digambar ulang saat ukuran kanvas berubah walau hasilnya sama (kanvas terhapus saat width berubah)', async () => {
    const draws: number[] = [];
    const proto = HTMLCanvasElement.prototype as unknown as { getContext: unknown };
    const original = proto.getContext;
    proto.getContext = function (this: HTMLCanvasElement) {
      return { clearRect: () => undefined, drawImage: () => draws.push(this.width) };
    };
    try {
      const bitmap = {} as ImageBitmap;
      const result = { kind: 'bitmap' as const, bitmap };
      const runner: CodeRunner = { draw: () => result, peek: () => result, last: () => undefined, subscribe: () => () => undefined };
      const el = code({ mode: 'canvas' });
      const m = mount(el, 40, { runner });
      const before = draws.length;
      m.rerender(
        <StageProvider value={createStageContext({ width: 500, height: 500, fps: 30, seed: 1, mode: 'render', theme: { colors: { accent: '#FF9A52' }, fonts: {} }, codeRunner: runner })}>
          <ReadinessProvider registry={undefined}>
            <ElementView el={el} frame={40} sceneDuration={120} />
          </ReadinessProvider>
        </StageProvider>,
      );
      expect(draws.length).toBeGreaterThan(before);
      expect(draws.at(-1)).toBe(200);
    } finally {
      proto.getContext = original;
    }
  });
});

