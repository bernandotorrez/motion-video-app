// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SceneElementData } from '@gerak/scene-spec';
import { ElementView } from '../elements/ElementView';
import { createStageContext, StageProvider } from '../stage/context';
import { ReadinessProvider, useFontReadiness } from './react';
import { ReadinessRegistry } from './registry';

afterEach(cleanup);

const image = (from = 0): SceneElementData =>
  ({ id: 'img1', type: 'image', name: 'Foto', from, transform: { x: 0, y: 0 }, assetId: 'a1', fit: 'cover' }) as unknown as SceneElementData;

function mount(el: SceneElementData, registry: ReadinessRegistry, warnings: string[] = []) {
  const stage = createStageContext({
    width: 1080, height: 1920, fps: 30, seed: 1,
    assetUrl: (id) => (id === 'a1' ? 'gerak-asset://p/a1.png' : undefined),
    reportWarning: (m) => warnings.push(m),
  });
  return render(
    <StageProvider value={stage}>
      <ReadinessProvider registry={registry}>
        <ElementView el={el} frame={5} sceneDuration={60} />
      </ReadinessProvider>
    </StageProvider>,
  );
}

describe('pelacakan gambar', () => {
  it('terdaftar saat dipasang dan selesai saat load', () => {
    const registry = new ReadinessRegistry();
    const { container } = mount(image(), registry);
    expect(registry.pending).toEqual(['img:gerak-asset://p/a1.png']);
    fireEvent.load(container.querySelector('img')!);
    expect(registry.isReady).toBe(true);
  });

  it('gambar pada elemen yang belum aktif tetap diprakira (agar frame nanti langsung siap)', () => {
    const registry = new ReadinessRegistry();
    mount(image(50), registry); // from=50, frame saat ini 5 → tersembunyi
    expect(registry.pending).toHaveLength(1);
  });

  it('gagal memuat: dilaporkan, tetapi tidak menahan render selamanya', () => {
    const registry = new ReadinessRegistry();
    const warnings: string[] = [];
    const { container } = mount(image(), registry, warnings);
    fireEvent.error(container.querySelector('img')!);
    expect(registry.isReady).toBe(true);
    expect(warnings.join(' ')).toContain('gagal dimuat');
  });

  it('dilepas (unmount) sebelum selesai → registry dibersihkan', () => {
    const registry = new ReadinessRegistry();
    const { unmount } = mount(image(), registry);
    expect(registry.isReady).toBe(false);
    unmount();
    expect(registry.isReady).toBe(true);
  });

  it('tanpa registry tidak terjadi apa-apa (preview biasa)', () => {
    const stage = createStageContext({ width: 100, height: 100, fps: 30, seed: 1, assetUrl: () => 'x.png' });
    expect(() =>
      render(<StageProvider value={stage}><ElementView el={image()} frame={5} sceneDuration={60} /></StageProvider>),
    ).not.toThrow();
  });
});

describe('useFontReadiness', () => {
  function FontProbe({ fonts }: { fonts: string[] }) {
    useFontReadiness(fonts);
    return null;
  }

  it('mendaftarkan font dan menyelesaikannya setelah document.fonts.load selesai', async () => {
    let finish!: () => void;
    const load = vi.fn(() => new Promise<unknown[]>((resolve) => (finish = () => resolve([]))));
    Object.defineProperty(document, 'fonts', { value: { load }, configurable: true });
    const registry = new ReadinessRegistry();
    render(<ReadinessProvider registry={registry}><FontProbe fonts={['800 16px "Baloo 2"']} /></ReadinessProvider>);
    expect(load).toHaveBeenCalledWith('800 16px "Baloo 2"');
    expect(registry.pending).toEqual(['font:800 16px "Baloo 2"']);
    finish();
    await registry.waitUntilReady();
    expect(registry.isReady).toBe(true);
  });
});
