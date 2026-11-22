// @vitest-environment jsdom
import '../../testSetup';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyProject, type ProjectDocumentData } from '@gerak/scene-spec';
import { PlayerController } from '../../../studio/player';
import { installBridge, ipcError } from '../../onboarding/testBridge';
import { THUMB_DEBOUNCE_MS, useSceneThumbnails } from './useSceneThumbnails';

function makeDoc(name = 'A'): ProjectDocumentData {
  const d = createEmptyProject({ title: 'T', aspect: '9:16', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.scenes = [{ id: 's1', storyboardId: 'sb1', name, recipe: 'object-spotlight', durationInFrames: 90, durationLocked: false, background: { kind: 'solid', color: '#000000' }, ambient: [], elements: [] }];
  return d;
}

const controller = () => new PlayerController({ fps: 30, starts: [0], total: 90 });

function Probe({ doc, c }: { doc: ProjectDocumentData; c: PlayerController }) {
  const urls = useSceneThumbnails('p1', doc, c);
  return <p data-testid="urls">{[...urls.entries()].map(([k, v]) => `${k}=${v}`).join(',')}</p>;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const result = (name: string) => ({ scenes: [{ sceneId: 's1', url: `gerak-asset://p1/thumbs/scene-s1-${name}.jpg` }], posterUpdated: false, rendered: 1 });
const flush = async (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

describe('useSceneThumbnails', () => {
  it('meminta setelah jeda tenang, mengirim dokumen terkini, dan menyimpan URL per adegan', async () => {
    const calls: { projectId: string; doc: ProjectDocumentData }[] = [];
    installBridge({ 'thumbs:generate': (i) => (calls.push(i as never), result('aaa')) });
    const c = controller();
    render(<Probe doc={makeDoc()} c={c} />);
    await flush(THUMB_DEBOUNCE_MS - 50);
    expect(calls).toHaveLength(0);
    await flush(100);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.projectId).toBe('p1');
    expect(screen.getByTestId('urls')).toHaveTextContent('s1=gerak-asset://p1/thumbs/scene-s1-aaa.jpg');
  });

  it('perubahan beruntun digabung: hanya satu permintaan dengan dokumen TERAKHIR', async () => {
    const calls: { doc: ProjectDocumentData }[] = [];
    installBridge({ 'thumbs:generate': (i) => (calls.push(i as never), result('bbb')) });
    const c = controller();
    const { rerender } = render(<Probe doc={makeDoc('A')} c={c} />);
    await flush(300);
    rerender(<Probe doc={makeDoc('B')} c={c} />);
    await flush(300);
    rerender(<Probe doc={makeDoc('C')} c={c} />);
    await flush(THUMB_DEBOUNCE_MS + 50);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.doc.scenes[0]!.name).toBe('C');
  });

  it('AC: tidak meminta selama pratinjau diputar; begitu dijeda, permintaan yang tertunda dikirim', async () => {
    const calls: unknown[] = [];
    installBridge({ 'thumbs:generate': (i) => (calls.push(i), result('ccc')) });
    const c = controller();
    c.play();
    render(<Probe doc={makeDoc()} c={c} />);
    await flush(THUMB_DEBOUNCE_MS * 3);
    expect(calls).toHaveLength(0);
    act(() => c.pause());
    await flush(THUMB_DEBOUNCE_MS + 50);
    expect(calls).toHaveLength(1);
    c.dispose();
  });

  it('galat menggambar diabaikan (hiasan): tak ada crash dan URL lama dipertahankan', async () => {
    let fail = false;
    installBridge({
      'thumbs:generate': () => {
        if (fail) throw ipcError('RENDER_FAILED', 'error.render.failed');
        return result('ddd');
      },
    });
    const c = controller();
    const { rerender } = render(<Probe doc={makeDoc('A')} c={c} />);
    await flush(THUMB_DEBOUNCE_MS + 50);
    expect(screen.getByTestId('urls')).toHaveTextContent('scene-s1-ddd');
    fail = true;
    rerender(<Probe doc={makeDoc('B')} c={c} />);
    await flush(THUMB_DEBOUNCE_MS + 50);
    expect(screen.getByTestId('urls')).toHaveTextContent('scene-s1-ddd');
  });

  it('respons berbentuk liar ditolak (tidak mengisi URL)', async () => {
    installBridge({ 'thumbs:generate': () => ({ scenes: 'bukan-daftar' }) });
    render(<Probe doc={makeDoc()} c={controller()} />);
    await flush(THUMB_DEBOUNCE_MS + 50);
    expect(screen.getByTestId('urls')).toHaveTextContent('');
  });
});
