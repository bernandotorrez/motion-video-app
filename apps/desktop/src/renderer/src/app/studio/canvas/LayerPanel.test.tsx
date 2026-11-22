// @vitest-environment jsdom
import '../../testSetup';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { useStore } from 'zustand';
import { buildTimeline } from '@gerak/engine';
import { createEmptyProject, type ProjectDocumentData, type SceneElementData } from '@gerak/scene-spec';
import { axe } from '../../../../../../../../packages/ui/src/test-utils';
import { createI18n } from '../../../i18n';
import { PlayerController } from '../../../studio/player';
import { createProjectStore, type ProjectStore } from '../projectStore';
import { locate } from './elementOps';
import { LayerPanel, type LayerSelection } from './LayerPanel';

const i18n = await createI18n('id');

const text = (id: string, name: string, over: Partial<SceneElementData> = {}): SceneElementData =>
  ({ id, name, type: 'text', from: 0, transform: { x: 0, y: 0 }, text: name, style: { font: '$display', size: 80, weight: 700, color: '$text', align: 'center' }, ...over }) as SceneElementData;

function makeDoc(): ProjectDocumentData {
  const d = createEmptyProject({ title: 'T', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
  const group = { id: 'g', name: 'Kelompok', type: 'group', from: 0, transform: { x: 0, y: 0 }, children: [text('c1', 'Anak satu'), text('c2', 'Anak dua')] } as unknown as SceneElementData;
  d.scenes = [{ id: 's1', storyboardId: 'sb1', name: 'A', recipe: 'object-spotlight', durationInFrames: 90, durationLocked: false, background: { kind: 'solid', color: '$bg' }, ambient: [], elements: [text('belakang', 'Latar'), group, text('depan', 'Judul', { locked: true })] }];
  return d;
}

function setup() {
  const store: ProjectStore = createProjectStore({ save: () => Promise.resolve() });
  const doc0 = makeDoc();
  store.load(doc0);
  const idx = buildTimeline(doc0);
  const controller = new PlayerController({ fps: 30, starts: idx.starts, total: idx.total });
  const selections: (LayerSelection | undefined)[] = [];
  function Host() {
    const doc = useStore(store.store, (s) => s.doc!);
    const [selection, setSelection] = useState<LayerSelection | undefined>();
    return (
      <I18nextProvider i18n={i18n}>
        <LayerPanel
          doc={doc}
          controller={controller}
          selection={selection}
          onSelect={(s) => {
            selections.push(s);
            setSelection(s);
          }}
          onEdit={(label, recipe) => void store.apply(label, recipe)}
        />
      </I18nextProvider>
    );
  }
  const utils = render(<Host />);
  const el = (id: string) => locate(store.store.getState().doc!, 's1', id)!.element;
  const rows = () => screen.getAllByRole('row');
  const history = () => store.store.getState().past.length;
  return { store, el, rows, history, selections, ...utils };
}

describe('LayerPanel', () => {
  it('pohon elemen adegan: paling depan di atas, anak grup bersarang; status terkunci/tersembunyi ada di nama baris', () => {
    const { rows } = setup();
    expect(screen.getByRole('treegrid', { name: 'Elemen adegan' })).toBeInTheDocument();
    expect(rows().map((r) => r.getAttribute('aria-label'))).toEqual(['Judul, terkunci', 'Kelompok', 'Anak dua', 'Anak satu', 'Latar']);
    expect(rows().map((r) => r.getAttribute('aria-level'))).toEqual(['1', '1', '2', '2', '1']);
  });

  it('memilih baris menyelaraskan seleksi (sceneId + elementId), termasuk elemen terkunci dan anak grup', async () => {
    const user = userEvent.setup();
    const { rows, selections } = setup();
    await user.click(rows()[0]!);
    expect(selections.at(-1)).toEqual({ sceneId: 's1', elementId: 'depan' });
    await user.click(rows()[3]!);
    expect(selections.at(-1)).toEqual({ sceneId: 's1', elementId: 'c1' });
    expect(rows()[3]).toHaveAttribute('aria-selected', 'true');
  });

  it('AC: tombol sembunyikan/kunci = aria-pressed, satu langkah undo, dan status diumumkan', async () => {
    const user = userEvent.setup();
    const { el, history, store, rows } = setup();
    const hide = screen.getByRole('button', { name: 'Sembunyikan Latar' });
    expect(hide).toHaveAttribute('aria-pressed', 'false');
    await user.click(hide);
    expect(el('belakang').hidden).toBe(true);
    expect(hide).toHaveAttribute('aria-pressed', 'true');
    expect(history()).toBe(1);
    expect(screen.getByText('Latar disembunyikan')).toBeInTheDocument();
    expect(rows().at(-1)).toHaveAttribute('aria-label', 'Latar, tersembunyi');

    await user.click(screen.getByRole('button', { name: 'Kunci Latar' }));
    expect(el('belakang').locked).toBe(true);
    expect(screen.getByText('Latar dikunci')).toBeInTheDocument();
    expect(rows().at(-1)).toHaveAttribute('aria-label', 'Latar, tersembunyi, terkunci');

    act(() => void store.undo());
    expect(el('belakang').locked).toBeUndefined();
  });

  it('AC: keyboard lengkap — H sembunyikan, L kunci, Alt+↑/↓ urutan, F2 ganti nama', async () => {
    const user = userEvent.setup();
    const { el, store, rows } = setup();
    await user.click(rows().at(-1)!); // Latar
    rows().at(-1)!.focus();
    await user.keyboard('h');
    expect(el('belakang').hidden).toBe(true);
    await user.keyboard('h');
    expect(el('belakang').hidden).toBeUndefined();
    await user.keyboard('l');
    expect(el('belakang').locked).toBe(true);

    // Alt+↑ = satu lapis ke depan.
    await user.keyboard('{Alt>}{ArrowUp}{/Alt}');
    expect(store.store.getState().doc!.scenes[0]!.elements.map((e) => e.id)).toEqual(['g', 'belakang', 'depan']);
    expect(screen.getByText(/Latar di lapis 2 dari 3/)).toBeInTheDocument();
    await user.keyboard('{Alt>}{ArrowDown}{ArrowDown}{/Alt}');
    expect(screen.getByText('Latar sudah paling belakang')).toBeInTheDocument();
    expect(store.store.getState().doc!.scenes[0]!.elements.map((e) => e.id)).toEqual(['belakang', 'g', 'depan']);
  });

  it('F2 / tombol Ganti nama: Enter menyimpan, Esc membatalkan, kosong ditolak; satu langkah undo', async () => {
    const user = userEvent.setup();
    const { el, history, rows } = setup();
    await user.click(rows().at(-1)!);
    rows().at(-1)!.focus();
    await user.keyboard('{F2}');
    const field = screen.getByRole('textbox', { name: 'Nama lapisan' });
    expect(field).toHaveFocus();
    expect(field).toHaveValue('Latar');
    await user.clear(field);
    await user.type(field, 'Langit malam{Enter}');
    expect(el('belakang').name).toBe('Langit malam');
    expect(history()).toBe(1);
    expect(screen.queryByRole('textbox', { name: 'Nama lapisan' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ganti nama lapisan' }));
    await user.type(screen.getByRole('textbox', { name: 'Nama lapisan' }), 'xyz{Escape}');
    expect(el('belakang').name).toBe('Langit malam');
    await user.click(screen.getByRole('button', { name: 'Ganti nama lapisan' }));
    await user.clear(screen.getByRole('textbox', { name: 'Nama lapisan' }));
    await user.keyboard('{Enter}');
    expect(el('belakang').name).toBe('Langit malam');
    expect(history()).toBe(1);
  });

  it('tombol Ganti nama / ke depan / ke belakang nonaktif tanpa seleksi, aktif dan bekerja dengan seleksi', async () => {
    const user = userEvent.setup();
    const { rows, store } = setup();
    for (const name of ['Ganti nama lapisan', 'Bawa ke depan', 'Kirim ke belakang']) expect(screen.getByRole('button', { name })).toBeDisabled();
    await user.click(rows().at(-1)!);
    await user.click(screen.getByRole('button', { name: 'Bawa ke depan' }));
    expect(store.store.getState().doc!.scenes[0]!.elements.map((e) => e.id)).toEqual(['g', 'belakang', 'depan']);
  });

  it('anak grup hanya berpindah di dalam grupnya', async () => {
    const user = userEvent.setup();
    const { rows, store } = setup();
    await user.click(rows()[3]!); // Anak satu
    rows()[3]!.focus();
    await user.keyboard('{Alt>}{ArrowUp}{/Alt}');
    const group = store.store.getState().doc!.scenes[0]!.elements[1] as unknown as { children: { id: string }[] };
    expect(group.children.map((c) => c.id)).toEqual(['c2', 'c1']);
    expect(store.store.getState().doc!.scenes[0]!.elements.map((e) => e.id)).toEqual(['belakang', 'g', 'depan']);
  });

  it('adegan tanpa elemen menjelaskan keadaannya', () => {
    const store = createProjectStore({ save: () => Promise.resolve() });
    const d = makeDoc();
    d.scenes[0]!.elements = [];
    store.load(d);
    const idx = buildTimeline(d);
    const controller = new PlayerController({ fps: 30, starts: idx.starts, total: idx.total });
    render(
      <I18nextProvider i18n={i18n}>
        <LayerPanel doc={d} controller={controller} selection={undefined} onSelect={() => undefined} onEdit={() => undefined} />
      </I18nextProvider>,
    );
    expect(screen.getByText('Adegan ini belum punya elemen.')).toBeInTheDocument();
  });

  it('lolos axe (struktur/ARIA)', async () => {
    const { container } = setup();
    expect(await axe(container)).toHaveNoViolations();
  });
});
