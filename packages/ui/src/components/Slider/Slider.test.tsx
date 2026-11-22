import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { Slider } from './Slider';

describe('Slider', () => {
  it('thumb bernama dari label; nilai terlihat; panah ±step, PageUp/PageDown ±10%, Home/End ke ujung', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Slider label="Kecerahan" defaultValue={50} minValue={0} maxValue={100} step={5} onChange={onChange} />);
    const thumb = screen.getByRole('slider', { name: 'Kecerahan' }) as HTMLInputElement;
    expect(thumb.value).toBe('50');
    await user.tab();
    expect(thumb).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith(55);
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(onChange).toHaveBeenLastCalledWith(45);
    await user.keyboard('{PageUp}');
    expect(onChange).toHaveBeenLastCalledWith(55);
    await user.keyboard('{End}');
    expect(thumb.value).toBe('100');
    await user.keyboard('{Home}');
    expect(thumb.value).toBe('0');
  });

  it('valueText: aria-valuetext pegangan dan teks nilai terlihat memakai teks kustom', async () => {
    const user = userEvent.setup();
    const text = (v: number) => `Detik ke ${v}`;
    render(<Slider label="Posisi" defaultValue={3} minValue={0} maxValue={10} valueText={text} />);
    const thumb = screen.getByRole('slider', { name: 'Posisi' });
    expect(thumb).toHaveAttribute('aria-valuetext', 'Detik ke 3');
    expect(screen.getByRole('status')).toHaveTextContent('Detik ke 3');
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(thumb).toHaveAttribute('aria-valuetext', 'Detik ke 4');
  });

  it('nilai ditampilkan sebagai output (terbaca)', () => {
    render(<Slider label="Volume" defaultValue={30} />);
    expect(screen.getByRole('status')).toHaveTextContent('30');
  });

  it('rentang: dua pegangan dengan nama masing-masing; tidak bisa saling melewati', async () => {
    const user = userEvent.setup();
    render(<Slider label="Potong klip" defaultValue={[20, 60]} thumbLabels={['Mulai', 'Selesai']} />);
    // Nama = label pegangan + label grup ("Mulai Potong klip"): pembaca layar tahu pegangan mana DAN untuk apa.
    const start = screen.getByRole('slider', { name: /Mulai.*Potong klip/ }) as HTMLInputElement;
    const end = screen.getByRole('slider', { name: /Selesai.*Potong klip/ }) as HTMLInputElement;
    expect(start.value).toBe('20');
    expect(end.value).toBe('60');
    start.focus();
    await user.keyboard('{End}');
    expect(Number(start.value)).toBeLessThanOrEqual(60);
  });

  it('nonaktif: tidak bisa diubah', async () => {
    const user = userEvent.setup();
    render(<Slider label="Kunci" defaultValue={10} isDisabled />);
    const thumb = screen.getByRole('slider') as HTMLInputElement;
    expect(thumb).toBeDisabled();
    await user.keyboard('{ArrowRight}');
    expect(thumb.value).toBe('10');
  });

  it('lolos axe: tunggal, rentang, nonaktif', async () => {
    const { container } = render(
      <div>
        <Slider label="Satu" defaultValue={10} />
        <Slider label="Dua" defaultValue={[10, 40]} thumbLabels={['Awal', 'Akhir']} />
        <Slider label="Tiga" defaultValue={10} isDisabled />
      </div>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
