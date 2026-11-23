// @vitest-environment jsdom
import '../../testSetup';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { buildTimeline } from '@gerak/engine';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import specV1 from '../../../../../../../../tests/fixtures/spec-v1.json';
import { axe } from '../../../../../../../../packages/ui/src/test-utils';
import { createI18n } from '../../../i18n';
import { PreviewPanel } from './PreviewPanel';
import { usePlayerController } from './usePlayerController';

const base = specV1 as unknown as { settings: { fps: number; width: number; height: number }; scenes: { id: string; name: string }[] };
const makeDoc = (scenes = 3) => ({ settings: base.settings, scenes: Array.from({ length: scenes }, (_, i) => ({ ...base.scenes[0]!, id: `s${i + 1}`, name: `Adegan ${i + 1}` })) }) as unknown as ProjectDocumentData;
const i18n = await createI18n('id');

function Host({ doc, reducedMotion }: { doc: ProjectDocumentData; reducedMotion: boolean }) {
  const { controller, timeline } = usePlayerController(doc);
  return <PreviewPanel doc={doc} controller={controller} timeline={timeline} reducedMotion={reducedMotion} selection={undefined} onSelect={() => undefined} onEdit={() => undefined} onEndGesture={() => undefined} />;
}

function setup(doc = makeDoc(), reducedMotion = false) {
  const utils = render(
    <I18nextProvider i18n={i18n}>
      <Host doc={doc} reducedMotion={reducedMotion} />
    </I18nextProvider>,
  );
  const starts = buildTimeline(doc).starts;
  const total = buildTimeline(doc).total;
  const slider = () => screen.getByRole('slider', { name: 'Posisi' }) as HTMLInputElement;
  const canvas = () => screen.getByRole('group', { name: /Kanvas pratinjau/ });
  return { ...utils, starts, total, slider, canvas };
}

describe('PreviewPanel — transport', () => {
  it('tidak diputar otomatis; posisi awal di adegan 1', () => {
    const { slider } = setup();
    expect(screen.getByRole('button', { name: 'Putar' })).toBeInTheDocument();
    expect(slider().value).toBe('0');
  });

  it('AC: slider posisi punya aria-valuetext (adegan + timecode) yang ikut berubah', async () => {
    const user = userEvent.setup();
    const { slider } = setup();
    expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Adegan 1 dari 3 · 00:00\.00 \/ \d\d:\d\d\.\d\d$/));
    slider().focus();
    await user.keyboard('{ArrowRight}');
    expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/^Adegan 1 dari 3 · 00:00\.03 /));
  });

  it('tombol: Putar ↔ Jeda, adegan berikutnya/sebelumnya, loop (aria-pressed)', async () => {
    const user = userEvent.setup();
    const { slider, starts } = setup();
    await user.click(screen.getByRole('button', { name: 'Putar' }));
    expect(screen.getByRole('button', { name: 'Jeda' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Jeda' }));
    await user.click(screen.getByRole('button', { name: 'Adegan berikutnya' }));
    expect(Number(slider().value)).toBe(starts[1]);
    await user.click(screen.getByRole('button', { name: 'Adegan sebelumnya' }));
    expect(Number(slider().value)).toBe(starts[0]);
    const loop = screen.getByRole('button', { name: 'Ulangi adegan' });
    expect(loop).toHaveAttribute('aria-pressed', 'false');
    await user.click(loop);
    expect(loop).toHaveAttribute('aria-pressed', 'true');
    await user.click(loop);
    expect(loop).toHaveAttribute('aria-pressed', 'false');
  });

  it('AC: semua shortcut transport berjalan saat fokus di preview', async () => {
    const user = userEvent.setup();
    const { canvas, slider, starts, total } = setup();
    canvas().focus();
    await user.keyboard('{ArrowRight}');
    expect(slider().value).toBe('1');
    await user.keyboard('{ArrowRight}{ArrowLeft}{ArrowLeft}');
    expect(slider().value).toBe('0');
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(slider().value).toBe('30');
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    expect(slider().value).toBe('0');
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
    expect(Number(slider().value)).toBe(starts[1]);
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}{Alt>}{ArrowLeft}{/Alt}');
    expect(Number(slider().value)).toBe(starts[1]);
    await user.keyboard('{End}');
    expect(Number(slider().value)).toBe(total - 1);
    await user.keyboard('{Home}');
    expect(slider().value).toBe('0');
    await user.keyboard('l');
    expect(screen.getByRole('button', { name: 'Ulangi adegan' })).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('l');
    expect(screen.getByRole('button', { name: 'Ulangi adegan' })).toHaveAttribute('aria-pressed', 'false');
    await user.keyboard(' ');
    expect(screen.getByRole('button', { name: 'Jeda' })).toBeInTheDocument();
    await user.keyboard(' ');
    expect(screen.getByRole('button', { name: 'Putar' })).toBeInTheDocument();
  });

  it('pintasan tidak merebut tombol: fokus di tombol Putar → panah tidak menggeser frame, Spasi memakai perilaku tombol', async () => {
    const user = userEvent.setup();
    const { slider } = setup();
    screen.getByRole('button', { name: 'Putar' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(slider().value).toBe('0');
    await user.keyboard(' ');
    expect(screen.getByRole('button', { name: 'Jeda' })).toBeInTheDocument(); // Spasi menekan tombol (sekali), bukan dua kali
  });

  it('kanvas mengumumkan pintasannya (aria-keyshortcuts) dan bisa dituju dengan Tab', async () => {
    const user = userEvent.setup();
    const { canvas } = setup();
    expect(canvas()).toHaveAttribute('aria-keyshortcuts', expect.stringContaining('Space'));
    await user.tab();
    expect(canvas()).toHaveFocus();
  });
});

describe('PreviewPanel — tampilan', () => {
  it('area aman dan zoom', async () => {
    const user = userEvent.setup();
    setup();
    const safe = screen.getByRole('button', { name: 'Tampilkan area aman' });
    expect(safe).toHaveAttribute('aria-pressed', 'false');
    await user.click(safe);
    expect(safe).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: /Zoom/ }));
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Muat', '50%', '100%', '200%']);
    await user.click(screen.getByRole('option', { name: '50%' }));
    expect(screen.getByRole('button', { name: /Zoom/ })).toHaveTextContent('50%');
  });

  it('gerak dikurangi: ada pemberitahuan dan tetap tidak diputar otomatis', () => {
    setup(makeDoc(), true);
    expect(screen.getByText(/Gerak dikurangi/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Putar' })).toBeInTheDocument();
  });

  it('tanpa gerak dikurangi tidak ada pemberitahuan', () => {
    setup();
    expect(screen.queryByText(/Gerak dikurangi/)).not.toBeInTheDocument();
  });

  it('proyek tanpa adegan: kontrol transport nonaktif dan keadaan kosong jelas', () => {
    setup(makeDoc(0));
    expect(screen.getByText('Belum ada adegan untuk dipratinjau.')).toBeInTheDocument();
    for (const name of ['Putar', 'Adegan berikutnya', 'Adegan sebelumnya', 'Ulangi adegan']) expect(screen.getByRole('button', { name })).toBeDisabled();
    expect(screen.getByRole('slider', { name: 'Posisi' })).toBeDisabled();
  });

  it('dokumen bertambah adegan → timeline pemutar diperbarui tanpa memulai ulang', async () => {
    const { rerender, slider, canvas } = setup(makeDoc(1));
    const user = userEvent.setup();
    canvas().focus();
    await user.keyboard('{End}');
    const lastOne = Number(slider().value);
    await act(async () => {
      rerender(
        <I18nextProvider i18n={i18n}>
          <Host doc={makeDoc(3)} reducedMotion={false} />
        </I18nextProvider>,
      );
    });
    expect(slider()).toHaveAttribute('aria-valuetext', expect.stringMatching(/dari 3/));
    expect(Number(slider().max)).toBeGreaterThan(lastOne);
  });

  it('M6 Wave 2: dropdown Lihat sebagai membingkai ulang pratinjau tanpa merusak dokumen sumber', async () => {
    const user = userEvent.setup();
    setup();
    const trigger = screen.getByRole('button', { name: /Lihat sebagai/ });
    await user.click(trigger);
    await user.click(await screen.findByRole('option', { name: '16:9' }));
    expect(trigger).toHaveTextContent('16:9');
  });

  it('lolos axe (struktur/ARIA)', async () => {
    const { container } = setup();
    expect(await axe(container)).toHaveNoViolations();
  });
});
