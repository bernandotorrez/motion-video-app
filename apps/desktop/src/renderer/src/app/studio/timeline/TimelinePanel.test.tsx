// @vitest-environment jsdom
import '../../testSetup';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildTimeline } from '@gerak/engine';
import { createEmptyProject, type ProjectDocumentData } from '@gerak/scene-spec';
import { axe } from '../../../../../../../../packages/ui/src/test-utils';
import { createI18n } from '../../../i18n';
import { PlayerController } from '../../../studio/player';
import { createProjectStore, type ProjectStore } from '../projectStore';
import { moveScene, removeScene, trimScene } from './sceneOps';
import { TimelinePanel } from './TimelinePanel';

const i18n = await createI18n('id');

function makeDoc(warnings = false): ProjectDocumentData {
  const d = createEmptyProject({ title: 'T', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.scenes = [1, 2, 3].map((n) => ({
    id: `a${n}`,
    storyboardId: `sb${n}`,
    name: `Babak ${n}`,
    recipe: 'object-spotlight' as const,
    durationInFrames: 150,
    durationLocked: false,
    background: { kind: 'solid' as const, color: '$bg' },
    ambient: [],
    elements: [],
    ...(warnings && n === 3 ? { validation: { warnings: ['Teks terlalu panjang', 'Kontras rendah'] } } : {}),
  }));
  return d;
}

function setup(over: { warnings?: boolean; scenes?: number; thumbnails?: Map<string, string> } = {}) {
  const store: ProjectStore = createProjectStore({ save: () => Promise.resolve() });
  const doc = makeDoc(over.warnings);
  if (over.scenes === 0) doc.scenes = [];
  store.load(doc);
  const idx = buildTimeline(doc);
  const controller = new PlayerController({ fps: 30, starts: idx.starts, total: idx.total });
  const selected: string[] = [];
  const removed: string[] = [];
  function Host() {
    const [d, setD] = [store.store.getState().doc!, 0] as const;
    void setD;
    return (
      <MemoryRouter>
        <I18nextProvider i18n={i18n}>
          <TimelinePanel
            doc={d}
            controller={controller}
            selectedSceneId={selected.at(-1)}
            onSelectScene={(id) => void selected.push(id)}
            onTrim={(id, frames, gesture) => store.apply(`Atur durasi ${id}`, (x) => void trimScene(x, id, frames), { gesture })}
            onTrimEnd={() => store.endGesture()}
            onMove={(id, delta) => store.apply(`Urutkan ${id}`, (x) => void moveScene(x, id, delta))}
            onRemove={(id) => {
              removed.push(id);
              store.apply(`Hapus ${id}`, (x) => void removeScene(x, id));
            }}
            storyboardHref="/project/p1/storyboard"
            thumbnails={over.thumbnails}
          />
        </I18nextProvider>
      </MemoryRouter>
    );
  }
  // Render ulang tiap perubahan store.
  const utils = render(<Host />);
  const rerender = () => utils.rerender(<Host />);
  store.store.subscribe(() => act(() => rerender()));
  const rows = () => screen.getAllByRole('row');
  return { store, controller, selected, removed, rows, ...utils };
}

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

describe('TimelinePanel', () => {
  it('daftar "Adegan": satu kartu per adegan dengan nama, nomor, durasi; lebar sebanding durasi', () => {
    const { rows } = setup();
    expect(screen.getByRole('grid', { name: 'Adegan' })).toBeInTheDocument();
    expect(rows()).toHaveLength(3);
    expect(within(rows()[0]!).getByText('Babak 1')).toBeInTheDocument();
    expect(within(rows()[0]!).getByText('5,0 dtk')).toBeInTheDocument();
    expect(rows()[0]!.style.width).toBe('320px'); // 5 dtk × 64 px
    expect(screen.getByText('3 adegan · total 00:15.00')).toBeInTheDocument();
  });

  it('thumbnail adegan tampil sebagai gambar dekoratif (alt kosong); adegan tanpa thumbnail memakai kotak kosong', () => {
    const { rows } = setup({ thumbnails: new Map([['a2', 'gerak-asset://p1/thumbs/scene-a2-abc.jpg']]) });
    const img = rows()[1]!.querySelector('img');
    expect(img).toHaveAttribute('src', 'gerak-asset://p1/thumbs/scene-a2-abc.jpg');
    expect(img).toHaveAttribute('alt', '');
    expect(rows()[0]!.querySelector('img')).toBeNull();
    expect(rows()[0]!.querySelector('[aria-hidden="true"][class*="bg-ui-overlay"]')).not.toBeNull();
  });

  it('peringatan tampil sebagai ikon + teks jumlah', () => {
    const { rows } = setup({ warnings: true });
    expect(within(rows()[2]!).getByText(/2 peringatan/)).toBeInTheDocument();
    expect(within(rows()[0]!).queryByText(/peringatan/)).not.toBeInTheDocument();
  });

  it('memilih/Enter pada kartu membuka adegan di preview (playhead pindah ke awal adegan)', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { rows, controller, selected } = setup();
    await user.tab();
    await user.keyboard('{ArrowRight}{ArrowRight}');
    await user.keyboard('{Enter}');
    expect(selected.at(-1)).toBe('a3');
    expect(controller.getSnapshot().frame).toBe(300);
    expect(rows()[2]).toHaveFocus();
  });

  it('AC: [ dan ] mengubah durasi ±1 dtk (Shift ±0,1 dtk) dan mengunci durasi', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { store, rows } = setup();
    await user.tab();
    await user.keyboard(']');
    expect(store.store.getState().doc!.scenes[0]).toMatchObject({ durationInFrames: 180, durationLocked: true });
    await user.keyboard('[[[[');  // di user-event "[[" = satu karakter "[" harfiah
    expect(store.store.getState().doc!.scenes[0]!.durationInFrames).toBe(120);
    await user.keyboard('{Shift>}]{/Shift}');
    expect(store.store.getState().doc!.scenes[0]!.durationInFrames).toBe(123);
    expect(rows()[0]!.style.width).toBe('262px');
    expect(screen.getByRole('status')).toHaveTextContent('Durasi adegan 1: 4,1 detik');
  });

  it('tekanan [ ] beruntun = satu langkah undo; berhenti sejenak = langkah baru', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { store } = setup();
    await user.tab();
    await user.keyboard(']]]');
    expect(store.store.getState().past).toHaveLength(1);
    await act(async () => void vi.advanceTimersByTime(700));
    await user.keyboard(']');
    expect(store.store.getState().past).toHaveLength(2);
    store.undo();
    expect(store.store.getState().doc!.scenes[0]!.durationInFrames).toBe(240);
  });

  it('durasi tidak turun di bawah ½ detik', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { store } = setup();
    await user.tab();
    await user.keyboard('[['.repeat(6));
    expect(store.store.getState().doc!.scenes[0]!.durationInFrames).toBe(15);
  });

  it('Alt+←/→ mengubah urutan adegan dan mengumumkan posisi baru; fokus tetap di kartu', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { store } = setup();
    await user.tab();
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
    expect(store.store.getState().doc!.scenes.map((s) => s.id)).toEqual(['a2', 'a1', 'a3']);
    expect(screen.getByRole('status')).toHaveTextContent('Adegan dipindah ke posisi 2 dari 3');
    await user.keyboard('{Alt>}{ArrowLeft}{ArrowLeft}{/Alt}');
    expect(store.store.getState().doc!.scenes.map((s) => s.id)).toEqual(['a1', 'a2', 'a3']);
  });

  it('Delete menghapus kartu yang fokus dan masuk riwayat (undo mengembalikan)', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { store, removed, rows } = setup();
    await user.tab();
    await user.keyboard('{ArrowRight}{Delete}');
    expect(removed).toEqual(['a2']);
    expect(rows()).toHaveLength(2);
    act(() => void store.undo());
    expect(rows()).toHaveLength(3);
  });

  it('seret tepi kanan = satu langkah undo untuk seluruh gerakan', () => {
    const { store, rows } = setup();
    const handle = rows()[0]!.querySelector('[class*="cursor-col-resize"]') as HTMLElement;
    handle.setPointerCapture = vi.fn();
    handle.hasPointerCapture = () => true;
    fireEvent.pointerDown(handle, { clientX: 100, pointerId: 1 });
    for (const x of [120, 160, 196]) fireEvent.pointerMove(handle, { clientX: x, pointerId: 1 });
    fireEvent.pointerUp(handle, { pointerId: 1 });
    // 96 px ≈ 1,5 dtk = 45 frame
    expect(store.store.getState().doc!.scenes[0]).toMatchObject({ durationInFrames: 195, durationLocked: true });
    expect(store.store.getState().past).toHaveLength(1);
  });

  it('timeline kosong menjelaskan keadaan dan menautkan ke Storyboard', () => {
    setup({ scenes: 0 });
    expect(screen.getByText('Belum ada adegan di timeline.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Buka Storyboard' })).toHaveAttribute('href', '/project/p1/storyboard');
  });

  it('lolos axe (struktur/ARIA)', async () => {
    vi.useRealTimers();
    const { container } = setup({ warnings: true });
    expect(await axe(container)).toHaveNoViolations();
  });
});
