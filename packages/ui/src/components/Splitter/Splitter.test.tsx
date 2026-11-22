import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { SplitView } from './Splitter';

const setup = (props: Partial<Parameters<typeof SplitView>[0]> = {}) =>
  render(
    <div style={{ width: 1000, height: 400 }}>
      <SplitView aria-label="Lebar panel properti" primary={<p>Kiri</p>} secondary={<p>Kanan</p>} {...props} />
    </div>,
  );
const sep = () => screen.getByRole('separator', { name: 'Lebar panel properti' });

describe('SplitView', () => {
  it('pemisah fokusable dengan nilai, batas, orientasi, dan kontrol panel', () => {
    setup({ defaultSize: 40, min: 20, max: 80 });
    expect(sep()).toHaveAttribute('tabindex', '0');
    expect(sep()).toHaveAttribute('aria-valuenow', '40');
    expect(sep()).toHaveAttribute('aria-valuemin', '20');
    expect(sep()).toHaveAttribute('aria-valuemax', '80');
    expect(sep()).toHaveAttribute('aria-orientation', 'vertical');
    expect(document.getElementById(sep().getAttribute('aria-controls')!)).toHaveTextContent('Kiri');
  });

  it('keyboard: ←/→ ± langkah, Shift ± langkah besar, Home/End ke batas; dijepit', async () => {
    const user = userEvent.setup();
    const onSizeChange = vi.fn();
    setup({ defaultSize: 50, min: 20, max: 80, step: 2, largeStep: 10, onSizeChange });
    await user.tab();
    expect(sep()).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(sep()).toHaveAttribute('aria-valuenow', '52');
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(sep()).toHaveAttribute('aria-valuenow', '48');
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(sep()).toHaveAttribute('aria-valuenow', '58');
    await user.keyboard('{End}');
    expect(sep()).toHaveAttribute('aria-valuenow', '80');
    await user.keyboard('{ArrowRight}');
    expect(sep()).toHaveAttribute('aria-valuenow', '80');
    await user.keyboard('{Home}');
    expect(sep()).toHaveAttribute('aria-valuenow', '20');
    expect(onSizeChange).toHaveBeenLastCalledWith(20);
  });

  it('atas-bawah: orientasi horizontal dan kunci ↑/↓', async () => {
    const user = userEvent.setup();
    setup({ direction: 'vertical', defaultSize: 50 });
    expect(sep()).toHaveAttribute('aria-orientation', 'horizontal');
    await user.tab();
    await user.keyboard('{ArrowDown}');
    expect(sep()).toHaveAttribute('aria-valuenow', '52');
    await user.keyboard('{ArrowLeft}');
    expect(sep()).toHaveAttribute('aria-valuenow', '52');
  });

  it('terkendali: size menentukan lebar panel utama dan tidak berubah tanpa pembaruan dari pemanggil', async () => {
    const user = userEvent.setup();
    const onSizeChange = vi.fn();
    setup({ size: 30, onSizeChange });
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(onSizeChange).toHaveBeenCalledWith(32);
    expect(sep()).toHaveAttribute('aria-valuenow', '30');
    expect(document.getElementById(sep().getAttribute('aria-controls')!)).toHaveStyle({ flexBasis: '30%' });
  });

  it('seret pointer menghitung persen dari kotak penampung', () => {
    const onSizeChange = vi.fn();
    const { container } = setup({ defaultSize: 50, onSizeChange });
    const root = container.firstElementChild!.firstElementChild as HTMLElement;
    root.getBoundingClientRect = () => ({ left: 100, top: 0, width: 1000, height: 400, right: 1100, bottom: 400, x: 100, y: 0, toJSON: () => ({}) });
    const s = sep();
    s.setPointerCapture = () => undefined;
    s.hasPointerCapture = () => true;
    fireEvent.pointerDown(s, { pointerId: 1 });
    fireEvent.pointerMove(s, { pointerId: 1, clientX: 400 });
    expect(onSizeChange).toHaveBeenLastCalledWith(30);
    fireEvent.pointerMove(s, { pointerId: 1, clientX: 2000 });
    expect(onSizeChange).toHaveBeenLastCalledWith(85);
  });

  it('lolos axe', async () => {
    const { container } = setup();
    expect(await axe(container)).toHaveNoViolations();
  });
});
