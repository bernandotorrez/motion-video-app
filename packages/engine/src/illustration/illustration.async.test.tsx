// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import type { SceneElementData } from '@gerak/scene-spec';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ElementView } from '../elements/ElementView';
import { ReadinessProvider } from '../readiness/react';
import { ReadinessRegistry } from '../readiness/registry';
import { createStageContext, StageProvider } from '../stage/context';
import { SHIP_SVG } from './__fixtures__/ship';

const el = (libraryId: string): SceneElementData =>
  ({ id: 'ship', type: 'illustration', name: 'Kapal', from: 0, transform: { x: 0, y: 0, width: 400 }, source: { libraryId }, partMotion: [{ part: 'part-flag', preset: 'wave', amplitude: 5, speed: 1 }] }) as SceneElementData;

function mount(libraryId: string, registry = new ReadinessRegistry()) {
  const warnings: string[] = [];
  const stage = createStageContext({
    width: 1000, height: 1000, fps: 30, seed: 1, theme: { colors: { primary: '#FF5E5B' }, fonts: {} },
    assetUrl: (id) => (id.startsWith('test/') ? `gerak-asset://t/${id.replace('/', '-')}.svg` : undefined),
    reportWarning: (m) => warnings.push(m),
  });
  const result = render(
    <StageProvider value={stage}>
      <ReadinessProvider registry={registry}>
        <ElementView el={el(libraryId)} frame={10} sceneDuration={100} />
      </ReadinessProvider>
    </StageProvider>,
  );
  return { ...result, registry, warnings };
}

const ok = (text: string) => ({ ok: true, status: 200, text: async () => text });
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => ok(SHIP_SVG)));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('IllustrationView — pemuatan asinkron', () => {
  it('terdaftar di registry sampai SVG termuat, lalu bagian bernama dirender dan digerakkan', async () => {
    const { registry, container } = mount('test/ship-a');
    expect(registry.pending).toEqual(['illustration:gerak-asset://t/test-ship-a.svg']);
    await registry.waitUntilReady();
    await vi.waitFor(() => expect(container.querySelector('#part-flag')).not.toBeNull());
    expect(container.querySelector<HTMLElement>('#part-flag')!.style.transformOrigin).toBe('0% 50%');
    expect(container.querySelector<HTMLElement>('#part-flag')!.style.transform).toContain('rotate(');
    expect(container.querySelector('#part-hull')!.getAttribute('style')).toBeNull();
  });

  it('URL yang sama dimuat sekali (cache) walau dipasang dua kali', async () => {
    const a = mount('test/ship-b');
    await a.registry.waitUntilReady();
    const b = mount('test/ship-b');
    await b.registry.waitUntilReady();
    expect((fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.filter((c) => String(c[0]).includes('ship-b'))).toHaveLength(1);
  });

  it('gagal memuat → peringatan, registry tetap selesai (render tidak menggantung)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404, text: async () => '' })));
    const { registry, warnings } = mount('test/ship-c');
    await registry.waitUntilReady();
    expect(warnings.join(' ')).toContain('Ilustrasi gagal dimuat');
    expect(warnings.join(' ')).toContain('HTTP 404');
  });

  it('dilepas sebelum selesai → registry dibersihkan', async () => {
    const { registry, unmount } = mount('test/ship-d');
    unmount();
    await registry.waitUntilReady();
    expect(registry.isReady).toBe(true);
  });
});
