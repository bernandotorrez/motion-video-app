// @vitest-environment jsdom
import '../../testSetup';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from 'zustand';
import { createEmptyProject, type ProjectDocumentData, type SceneElementData } from '@gerak/scene-spec';
import { createI18n } from '../../../i18n';
import { PreviewPanel, type ElementSelection } from '../preview/PreviewPanel';
import { usePlayerController } from '../preview/usePlayerController';
import { createProjectStore, type ProjectStore } from '../projectStore';

const i18n = await createI18n('id');

const text = (id: string, name: string, over: Partial<SceneElementData> = {}): SceneElementData =>
  ({ id, name, type: 'text', from: 0, transform: { x: 0, y: 0 }, text: `Teks ${name}`, style: { font: '$display', size: 80, weight: 700, color: '$text', align: 'center' }, ...over }) as SceneElementData;

function makeDoc(): ProjectDocumentData {
  const d = createEmptyProject({ title: 'T', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.scenes = [
    {
      id: 's1', storyboardId: 'sb1', name: 'A', recipe: 'object-spotlight', durationInFrames: 150, durationLocked: false,
      background: { kind: 'solid', color: '$bg' }, ambient: [],
      elements: [text('belakang', 'Belakang'), text('depan', 'Depan'), text('kunci', 'Kunci', { locked: true })],
    },
  ];
  return d;
}

/** Kotak layar tiruan (jsdom tak punya layout): belakang & depan bertumpuk, kunci terpisah. Kanvas 960 px untuk 1920 unit = 0,5 px/unit. */
const BOXES: Record<string, { left: number; top: number; width: number; height: number }> = {
  belakang: { left: 100, top: 100, width: 200, height: 100 },
  depan: { left: 200, top: 150, width: 200, height: 100 },
  kunci: { left: 450, top: 20, width: 80, height: 40 },
};
const rect = (b: { left: number; top: number; width: number; height: number }) => ({ ...b, right: b.left + b.width, bottom: b.top + b.height, x: b.left, y: b.top, toJSON: () => ({}) }) as DOMRect;

let original: typeof Element.prototype.getBoundingClientRect;
beforeEach(() => {
  original = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const id = this.getAttribute('data-gk-el');
    if (id && BOXES[id]) return rect(BOXES[id]);
    if (this.getAttribute('role') === 'presentation') return rect({ left: 0, top: 0, width: 960, height: 540 });
    return rect({ left: 0, top: 0, width: 0, height: 0 });
  };
  HTMLElement.prototype.setPointerCapture = () => undefined;
  HTMLElement.prototype.hasPointerCapture = () => true;
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  Element.prototype.getBoundingClientRect = original;
  vi.useRealTimers();
});

function setup() {
  const store: ProjectStore = createProjectStore({ save: () => Promise.resolve() });
  store.load(makeDoc());
  function Host() {
    const doc = useStore(store.store, (s) => s.doc!);
    const { controller, timeline } = usePlayerController(doc);
    const [selection, setSelection] = useState<ElementSelection | undefined>();
    return (
      <I18nextProvider i18n={i18n}>
        <PreviewPanel
          doc={doc}
          controller={controller}
          timeline={timeline}
          reducedMotion={false}
          selection={selection}
          onSelect={setSelection}
          onEdit={(label, recipe, gesture) => void store.apply(label, recipe, gesture ? { gesture } : undefined)}
          onEndGesture={() => store.endGesture()}
        />
      </I18nextProvider>
    );
  }
  const utils = render(<Host />);
  const el = (id: string) => store.store.getState().doc!.scenes[0]!.elements.find((e) => e.id === id)!;
  const overlay = () => document.querySelector('[role="presentation"]') as HTMLElement;
  const canvas = () => screen.getByRole('group', { name: /Kanvas pratinjau/ });
  const selectionBox = () => document.querySelector('[aria-hidden="true"][class*="border-ui-accent"]');
  const history = () => store.store.getState().past.length;
  const announced = () => screen.getByText(/Dipilih:|Pilihan dilepas/).textContent ?? '';
  return { store, el, overlay, canvas, selectionBox, history, announced, ...utils };
}

describe('Canvas — pilih dengan mouse', () => {
  it('klik memilih elemen paling depan di titik itu (z-order), klik kosong melepas', () => {
    const { overlay, selectionBox, announced } = setup();
    fireEvent.pointerDown(overlay(), { clientX: 250, clientY: 180, button: 0, pointerId: 1 }); // tumpang tindih → depan
    expect(announced()).toContain('Dipilih: Depan');
    expect(selectionBox()).not.toBeNull();
    fireEvent.pointerUp(overlay(), { pointerId: 1 });
    fireEvent.pointerDown(overlay(), { clientX: 110, clientY: 110, button: 0, pointerId: 1 }); // hanya belakang
    expect(announced()).toContain('Dipilih: Belakang');
    fireEvent.pointerUp(overlay(), { pointerId: 1 });
    fireEvent.pointerDown(overlay(), { clientX: 5, clientY: 5, button: 0, pointerId: 1 });
    expect(announced()).toBe('Pilihan dilepas');
    expect(selectionBox()).toBeNull();
  });

  it('elemen terkunci tidak bisa dipilih dengan klik', () => {
    const { overlay, selectionBox } = setup();
    fireEvent.pointerDown(overlay(), { clientX: 470, clientY: 30, button: 0, pointerId: 1 });
    expect(selectionBox()).toBeNull();
  });

  it('AC: seret badan = satu langkah undo untuk seluruh gerakan; undo mengembalikan posisi', () => {
    const { overlay, el, history, store } = setup();
    fireEvent.pointerDown(overlay(), { clientX: 250, clientY: 180, button: 0, pointerId: 1 });
    for (const x of [260, 280, 300]) fireEvent.pointerMove(overlay(), { clientX: x, clientY: 180, pointerId: 1 });
    fireEvent.pointerUp(overlay(), { pointerId: 1 });
    expect(el('depan').transform.x).toBe(100); // 50 px ÷ 0,5 px/unit
    expect(el('depan').transform.y).toBe(0);
    expect(history()).toBe(1);
    act(() => void store.undo());
    expect(el('depan').transform.x).toBe(0);
  });

  it('AC: pegangan sudut = skala, pegangan atas = putar; masing-masing satu langkah undo per gesture', () => {
    const { overlay, el, history, selectionBox } = setup();
    fireEvent.pointerDown(overlay(), { clientX: 250, clientY: 180, button: 0, pointerId: 1 });
    fireEvent.pointerUp(overlay(), { pointerId: 1 });
    const before = history();
    const corner = selectionBox()!.querySelector('[class*="cursor-nwse-resize"]') as HTMLElement;
    // Pusat 'depan' = (300, 200). Dari (400, 250) menjauh → skala naik.
    fireEvent.pointerDown(corner, { clientX: 400, clientY: 250, pointerId: 2 });
    fireEvent.pointerMove(corner, { clientX: 500, clientY: 300, pointerId: 2 });
    fireEvent.pointerUp(corner, { pointerId: 2 });
    expect(el('depan').transform.scale).toBeGreaterThan(1.5);
    expect(history()).toBe(before + 1);

    const rotate = selectionBox()!.querySelector('[class*="cursor-grab"]') as HTMLElement;
    fireEvent.pointerDown(rotate, { clientX: 300, clientY: 100, pointerId: 3 }); // di atas pusat
    fireEvent.pointerMove(rotate, { clientX: 400, clientY: 200, pointerId: 3 }); // ke kanan = +90°
    fireEvent.pointerUp(rotate, { pointerId: 3 });
    expect(el('depan').transform.rotation).toBeCloseTo(90, 0);
    expect(history()).toBe(before + 2);
  });
});

describe('Canvas — keyboard setara mouse', () => {
  it('Tab berpindah antar elemen sesuai z-order, Shift+Tab mundur, di ujung Tab keluar dari kanvas', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { canvas, announced } = setup();
    canvas().focus();
    await user.tab();
    expect(announced()).toContain('Dipilih: Belakang');
    await user.tab();
    expect(announced()).toContain('Dipilih: Depan');
    await user.tab({ shift: true });
    expect(announced()).toContain('Dipilih: Belakang');
    await user.tab();
    await user.tab(); // 'kunci' terkunci dan dilewati; setelah 'Depan' fokus keluar dari kanvas
    expect(canvas()).not.toHaveFocus();
  });

  it('AC: panah menggeser 1 unit, Shift+panah 10 unit; tekanan beruntun = satu langkah undo', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { canvas, el, history } = setup();
    canvas().focus();
    await user.tab();
    await user.tab(); // Depan
    await user.keyboard('{ArrowRight}{ArrowRight}{Shift>}{ArrowDown}{/Shift}');
    // Semua panah memakai gesture 'key-move-…' yang sama → digabung.
    expect(el('depan').transform).toMatchObject({ x: 2, y: 10 });
    expect(history()).toBe(1);
  });

  it('+ / − mengubah skala 5%, , / . memutar 1° (< / > 15°)', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { canvas, el } = setup();
    canvas().focus();
    await user.tab();
    await user.keyboard('++-');
    expect(el('belakang').transform.scale).toBeCloseTo(1.05, 2);
    await user.keyboard('..,');
    expect(el('belakang').transform.rotation).toBe(1);
    await user.keyboard('{Shift>}>{/Shift}');
    expect(el('belakang').transform.rotation).toBe(16);
  });

  it('jeda > 600 ms memisahkan langkah undo', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { canvas, history } = setup();
    canvas().focus();
    await user.tab();
    await user.keyboard('{ArrowRight}');
    await act(async () => void vi.advanceTimersByTime(700));
    await user.keyboard('{ArrowRight}');
    expect(history()).toBe(2);
  });

  it('Escape melepas pilihan sehingga panah kembali menjadi transport', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { canvas, announced, el } = setup();
    canvas().focus();
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(el('belakang').transform.x).toBe(1);
    await user.keyboard('{Escape}');
    expect(announced()).toBe('Pilihan dilepas');
    await user.keyboard('{ArrowRight}');
    expect(el('belakang').transform.x).toBe(1); // tidak bergeser lagi
    expect((screen.getByRole('slider', { name: 'Posisi' }) as HTMLInputElement).value).toBe('1'); // frame maju
  });

  it('pilihan diumumkan untuk pembaca layar dengan petunjuk pintasan', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { canvas, announced } = setup();
    canvas().focus();
    await user.tab();
    expect(announced()).toMatch(/Dipilih: Belakang\. Panah menggeser/);
  });
});

describe('Canvas — edit teks inline', () => {
  it('Enter pada elemen teks terpilih membuka editor; Enter menyimpan satu langkah undo; fokus kembali ke kanvas', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { canvas, el, history } = setup();
    canvas().focus();
    await user.tab();
    await user.keyboard('{Enter}');
    const editor = screen.getByRole('textbox', { name: 'Teks elemen' });
    expect(editor).toHaveFocus();
    expect(editor).toHaveValue('Teks Belakang');
    await user.clear(editor);
    await user.type(editor, 'Judul baru{Enter}');
    expect((el('belakang') as { text: string }).text).toBe('Judul baru');
    expect(history()).toBe(1);
    expect(screen.queryByRole('textbox', { name: 'Teks elemen' })).not.toBeInTheDocument();
    expect(canvas()).toHaveFocus();
  });

  it('Escape membatalkan tanpa mengubah; teks kosong ditolak', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { canvas, el, history } = setup();
    canvas().focus();
    await user.tab();
    await user.keyboard('{Enter}');
    await user.type(screen.getByRole('textbox', { name: 'Teks elemen' }), 'xyz{Escape}');
    expect((el('belakang') as { text: string }).text).toBe('Teks Belakang');
    await user.keyboard('{Enter}');
    await user.clear(screen.getByRole('textbox', { name: 'Teks elemen' }));
    await user.keyboard('{Enter}');
    expect((el('belakang') as { text: string }).text).toBe('Teks Belakang');
    expect(history()).toBe(0);
  });

  it('klik ganda pada teks membuka editor; huruf/spasi di editor tidak memicu pintasan kanvas', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { overlay, el } = setup();
    fireEvent.pointerDown(overlay(), { clientX: 250, clientY: 180, button: 0, pointerId: 1 });
    fireEvent.pointerUp(overlay(), { pointerId: 1 });
    fireEvent.doubleClick(overlay(), { clientX: 250, clientY: 180 });
    const editor = screen.getByRole('textbox', { name: 'Teks elemen' });
    await user.type(editor, ' + . , l ');
    expect(el('depan').transform).toMatchObject({ x: 0, y: 0 });
    expect(el('depan').transform.scale).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Putar' })).toBeInTheDocument(); // Spasi tidak memutar
  });
});
