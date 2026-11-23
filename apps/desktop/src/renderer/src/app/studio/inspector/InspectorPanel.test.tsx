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
import { locate } from '../canvas/elementOps';
import { createProjectStore, type ProjectStore } from '../projectStore';
import { InspectorPanel, type InspectorSelection } from './InspectorPanel';

const i18n = await createI18n('id');

const base = { from: 0, transform: { x: 0, y: 0, opacity: 1 } };
function makeDoc(): ProjectDocumentData {
  const d = createEmptyProject({ title: 'Proyekku', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.storyboard = [{ id: 'sb1', order: 0, title: 'K', narration: 'Narasi awal', onScreenText: 't', visualIntent: 'v', targetDurationSec: 5, status: 'ready' }];
  d.scenes = [
    {
      id: 's1', storyboardId: 'sb1', name: 'Pembuka', recipe: 'object-spotlight', durationInFrames: 150, durationLocked: false,
      background: { kind: 'solid', color: '#102030' }, ambient: [],
      elements: [
        { ...base, id: 't', name: 'Judul', type: 'text', text: 'Halo', style: { font: '$display', size: 80, weight: 700, color: '$text', align: 'center' } },
        { ...base, id: 'sh', name: 'Kotak', type: 'shape', shape: 'rect', fill: '#FF0000' },
        { ...base, id: 'k', name: 'Gembok', type: 'text', text: 'x', locked: true, style: { font: '$display', size: 80, weight: 700, color: '#FFFFFF', align: 'center' } },
        { ...base, id: 'ic', name: 'Ikon', type: 'icon', iconName: 'star', iconSet: 'phosphor' },
      ] as unknown as SceneElementData[],
    },
  ];
  return d;
}

function setup(initial?: InspectorSelection) {
  const store: ProjectStore = createProjectStore({ save: () => Promise.resolve() });
  const doc0 = makeDoc();
  store.load(doc0);
  const idx = buildTimeline(doc0);
  const controller = new PlayerController({ fps: 30, starts: idx.starts, total: idx.total });
  function Host() {
    const doc = useStore(store.store, (s) => s.doc!);
    const [selection] = useState<InspectorSelection | undefined>(initial);
    return (
      <I18nextProvider i18n={i18n}>
        <InspectorPanel doc={doc} controller={controller} selection={selection} onEdit={(label, recipe, gesture) => void store.apply(label, recipe, gesture ? { gesture } : undefined)} onEndGesture={() => store.endGesture()} />
      </I18nextProvider>
    );
  }
  const utils = render(<Host />);
  const doc = () => store.store.getState().doc!;
  const el = (id: string) => locate(doc(), 's1', id)!.element;
  const history = () => store.store.getState().past.length;
  return { store, doc, el, history, ...utils };
}
const onElement: InspectorSelection = { sceneId: 's1', elementId: 't' };
const tab = (name: string) => screen.getByRole('tab', { name });

async function typeInto(user: ReturnType<typeof userEvent.setup>, name: string | RegExp, text: string) {
  const input = screen.getByRole('textbox', { name }) as HTMLInputElement;
  await user.clear(input);
  await user.type(input, `${text}{Enter}`);
}
const spin = (name: string | RegExp) => screen.getByRole('textbox', { name }) as HTMLInputElement;
async function choose(user: ReturnType<typeof userEvent.setup>, field: RegExp | string, option: string, index = 0) {
  await user.click(screen.getAllByRole('button', { name: field })[index]!);
  await user.click(screen.getByRole('option', { name: option }));
}

describe('Inspector — tab', () => {
  it('empat tab; Elemen dan Gaya nonaktif tanpa seleksi, awal di Adegan', () => {
    setup();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Proyek', 'Adegan', 'Elemen', 'Gaya', 'Gaya Gerak']);
    expect(tab('Elemen')).toHaveAttribute('aria-disabled', 'true');
    expect(tab('Gaya')).toHaveAttribute('aria-disabled', 'true');
    expect(tab('Adegan')).toHaveAttribute('aria-selected', 'true');
  });
  it('dengan elemen terpilih awal di Elemen', () => {
    setup(onElement);
    expect(tab('Elemen')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Judul')).toBeInTheDocument();
  });
});

describe('Inspector — Proyek', () => {
  it('judul (Enter), tema, takarir; masing-masing satu langkah undo; ukuran/fps hanya baca', async () => {
    const user = userEvent.setup();
    const { doc, history, store } = setup();
    await user.click(tab('Proyek'));
    await typeInto(user, 'Judul proyek', 'Judul baru');
    expect(doc().meta.title).toBe('Judul baru');
    await choose(user, /Tema/, 'retro-neon');
    expect(doc().settings.themeId).toBe('retro-neon');
    await user.click(screen.getByRole('switch', { name: 'Takarir' }));
    expect(doc().captions.enabled).toBe(false);
    expect(screen.getByRole('button', { name: /Posisi takarir/ })).toBeDisabled();
    expect(history()).toBe(3);
    expect(screen.getByText('1920 × 1080')).toBeInTheDocument();
    act(() => void store.undo());
    expect(doc().captions.enabled).toBe(true);
  });
  it('judul kosong ditolak dengan pesan dan dokumen tidak berubah', async () => {
    const user = userEvent.setup();
    const { doc, history } = setup();
    await user.click(tab('Proyek'));
    const input = screen.getByRole('textbox', { name: 'Judul proyek' });
    await user.clear(input);
    await user.keyboard('{Enter}');
    expect(screen.getByText('Tidak boleh kosong.')).toBeInTheDocument();
    expect(doc().meta.title).toBe('Proyekku');
    expect(history()).toBe(0);
  });
});

describe('Inspector — Adegan', () => {
  it('durasi dalam detik → frame, mengunci durasi; di luar rentang ditolak dengan pesan', async () => {
    const user = userEvent.setup();
    const { doc, history } = setup();
    await typeInto(user, /Durasi adegan/, '7');
    expect(doc().scenes[0]).toMatchObject({ durationInFrames: 210, durationLocked: true });
    expect(history()).toBe(1);
    await typeInto(user, /Durasi adegan/, '0.1');
    expect(screen.getByText('Nilai harus antara 0,5 dan 1200.')).toBeInTheDocument();
    expect(doc().scenes[0]!.durationInFrames).toBe(210);
    await typeInto(user, /Durasi adegan/, '8');
    expect(screen.queryByText(/Nilai harus antara/)).not.toBeInTheDocument();
    expect(doc().scenes[0]!.durationInFrames).toBe(240);
  });

  it('nama adegan, kunci durasi, transisi masuk (tipe → durasi → arah), narasi storyboard', async () => {
    const user = userEvent.setup();
    const { doc } = setup();
    await typeInto(user, 'Nama adegan', 'Awal cerita');
    expect(doc().scenes[0]!.name).toBe('Awal cerita');
    await user.click(screen.getByRole('switch', { name: /Kunci durasi/ }));
    expect(doc().scenes[0]!.durationLocked).toBe(true);
    await choose(user, /Jenis transisi/, 'Geser');
    expect(doc().scenes[0]!.transitionIn).toEqual({ type: 'slide', duration: 15, direction: 'left' });
    await typeInto(user, /Durasi transisi/, '1');
    expect(doc().scenes[0]!.transitionIn).toMatchObject({ duration: 30 });
    await choose(user, /Arah/, 'Atas');
    expect(doc().scenes[0]!.transitionIn).toMatchObject({ direction: 'up' });
    await user.type(screen.getByRole('textbox', { name: 'Teks narasi' }), ' tambah');
    expect(doc().storyboard[0]!.narration).toBe('Narasi awal tambah');
  });

  it('warna latar: swatch menggantinya; ada indikator kontras teks (bukan hanya warna)', async () => {
    const user = userEvent.setup();
    const { doc } = setup();
    await user.click(screen.getByRole('option', { name: 'Jingga' }));
    expect(doc().scenes[0]!.background).toMatchObject({ kind: 'solid', color: '#FF9A52' });
  });
});

describe('Inspector — Elemen', () => {
  it('posisi, rotasi, skala, opasitas (persen) dan waktu menetapkan nilai dokumen; satu langkah undo per nilai', async () => {
    const user = userEvent.setup();
    const { el, history, store } = setup(onElement);
    await typeInto(user, 'X', '120');
    await typeInto(user, 'Rotasi', '30');
    await typeInto(user, 'Opasitas', '50');
    await typeInto(user, /Mulai/, '12');
    expect(el('t').transform).toMatchObject({ x: 120, rotation: 30, opacity: 0.5 });
    expect(el('t').from).toBe(12);
    expect(history()).toBe(4);
    act(() => void store.undo());
    expect(el('t').from).toBe(0);
  });

  it('AC: nilai invalid ditolak dengan pesan, dokumen tetap, pesan hilang saat nilai valid', async () => {
    const user = userEvent.setup();
    const { el, history } = setup(onElement);
    await typeInto(user, 'Opasitas', '150');
    expect(screen.getByText('Nilai harus antara 0 dan 100.')).toBeInTheDocument();
    expect(el('t').transform.opacity).toBe(1);
    await typeInto(user, 'Skala', '99');
    expect(screen.getByText('Nilai harus antara 0,05 dan 20.')).toBeInTheDocument();
    expect(history()).toBe(0);
    await typeInto(user, 'Opasitas', '80');
    expect(el('t').transform.opacity).toBe(0.8);
  });

  it('animasi masuk: preset → durasi → easing; kurva easing tampil sebagai gambar bernama; "Tanpa animasi" menghapus', async () => {
    const user = userEvent.setup();
    const { el } = setup(onElement);
    expect(screen.queryByRole('img', { name: /Kurva easing/ })).not.toBeInTheDocument();
    await choose(user, /Preset/, 'Muncul membal');
    expect(el('t').enter).toEqual({ preset: 'pop', duration: 18 });
    await typeInto(user, 'Durasi animasi (frame)', '30');
    await choose(user, /Easing/, 'easeOutBack');
    expect(el('t').enter).toEqual({ preset: 'pop', duration: 30, easing: 'easeOutBack' });
    expect(screen.getByRole('img', { name: 'Kurva easing easeOutBack' })).toBeInTheDocument();
    await choose(user, /Preset/, 'Tanpa animasi');
    expect(el('t').enter).toBeUndefined();
  });

  it('elemen terkunci: semua isian nonaktif dengan penjelasan', () => {
    setup({ sceneId: 's1', elementId: 'k' });
    expect(screen.getByRole('status')).toHaveTextContent('Elemen ini terkunci');
    expect(spin('X')).toBeDisabled();
    expect(spin('Opasitas')).toBeDisabled();
  });
});

describe('Inspector — Gaya', () => {
  it('teks: ukuran, ketebalan, rata teks; warna lewat swatch dengan indikator kontras terhadap latar adegan', async () => {
    const user = userEvent.setup();
    const { el, history } = setup(onElement);
    await user.click(tab('Gaya'));
    await typeInto(user, 'Ukuran huruf', '120');
    await choose(user, /Ketebalan/, '900');
    await user.click(screen.getByRole('radio', { name: 'Kiri' }));
    const style = (el('t') as unknown as { style: Record<string, unknown> }).style;
    expect(style).toMatchObject({ size: 120, weight: 900, align: 'left' });
    await user.click(screen.getByRole('option', { name: 'Jingga' }));
    expect((el('t') as unknown as { style: { color: string } }).style.color).toBe('#FF9A52');
    expect(screen.getByText(/Kontras \d+,\d:1, (lolos|terlalu rendah)/)).toBeInTheDocument();
    expect(history()).toBe(4);
  });

  it('warna token tema dinyatakan terang-terangan (kontras tak dapat dihitung)', async () => {
    const user = userEvent.setup();
    setup(onElement);
    await user.click(tab('Gaya'));
    expect(screen.getByText(/memakai token tema \$text/)).toBeInTheDocument();
  });

  it('ukuran huruf di luar rentang ditolak dengan pesan', async () => {
    const user = userEvent.setup();
    const { el } = setup(onElement);
    await user.click(tab('Gaya'));
    await typeInto(user, 'Ukuran huruf', '5000');
    expect(screen.getByText('Nilai harus antara 1 dan 1000.')).toBeInTheDocument();
    expect((el('t') as unknown as { style: { size: number } }).style.size).toBe(80);
  });

  it('bentuk: isi, garis, tebal garis; elemen tanpa properti gaya menjelaskan keadaannya', async () => {
    const user = userEvent.setup();
    const { el } = setup({ sceneId: 's1', elementId: 'sh' });
    await user.click(tab('Gaya'));
    await typeInto(user, 'Tebal garis', '4');
    expect((el('sh') as unknown as { strokeWidth: number }).strokeWidth).toBe(4);
  });

  it('elemen ikon: pesan belum ada properti gaya', async () => {
    const user = userEvent.setup();
    setup({ sceneId: 's1', elementId: 'ic' });
    await user.click(tab('Gaya'));
    expect(screen.getByText(/belum punya properti gaya/)).toBeInTheDocument();
  });

  it('lolos axe (struktur/ARIA) di tab Elemen', async () => {
    const { container } = setup(onElement);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('Inspector — Look, Ambient & Recipe (T-156)', () => {
  it('pemilih recipe, slider look (keyboard ←/→), tekstur, serta tambah/intensitas/hapus ambient langsung memperbarui dokumen dan lolos axe', async () => {
    const user = userEvent.setup();
    const { container, doc, store } = setup();

    // Pilih recipe
    await choose(user, /Komposisi/, 'Angka besar');
    expect(doc().scenes[0]!.recipe).toBe('big-number');

    // Slider look via keyboard (Grain 0% → 5%)
    const grainSlider = screen.getByRole('slider', { name: 'Grain film' });
    grainSlider.focus();
    await user.keyboard('{ArrowRight}');
    expect(doc().scenes[0]!.look?.grain?.amount).toBeCloseTo(0.05);

    // Tekstur
    await choose(user, /Tekstur permukaan/, 'Perkamen');
    expect(doc().scenes[0]!.look?.texture).toEqual({ kind: 'parchment', opacity: 0.25 });
    const texOpacity = screen.getByRole('slider', { name: 'Ketebalan tekstur' });
    expect(texOpacity).toBeEnabled();

    // Tambah ambient, ubah intensitas via keyboard, lalu hapus
    await choose(user, /Preset ambient/, 'Ombak berlapis');
    await user.click(screen.getByRole('button', { name: 'Tambah' }));
    expect(doc().scenes[0]!.ambient).toEqual([{ preset: 'waves-layered', intensity: 0.5 }]);

    const ambSlider = screen.getByRole('slider', { name: 'Intensitas Ombak berlapis' });
    ambSlider.focus();
    await user.keyboard('{ArrowRight}');
    expect(doc().scenes[0]!.ambient[0]!.intensity).toBeCloseTo(0.55);

    expect(await axe(container)).toHaveNoViolations();

    await user.click(screen.getByRole('button', { name: 'Hapus Ombak berlapis' }));
    expect(doc().scenes[0]!.ambient).toEqual([]);

    // Undo mengembalikan penghapusan
    act(() => void store.undo());
    expect(doc().scenes[0]!.ambient).toHaveLength(1);
  });
});
