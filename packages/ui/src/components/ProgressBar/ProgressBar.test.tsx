import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from '../../test-utils';
import { ProgressBar } from './ProgressBar';

describe('ProgressBar', () => {
  it('role=progressbar bernama, nilai 0–100 terbaca dan teks nilai bawaan persen', () => {
    render(<ProgressBar label="Merender" value={42} />);
    const p = screen.getByRole('progressbar', { name: 'Merender' });
    expect(p).toHaveAttribute('aria-valuenow', '42');
    expect(p).toHaveAttribute('aria-valuemin', '0');
    expect(p).toHaveAttribute('aria-valuemax', '100');
    expect(p).toHaveAttribute('aria-valuetext', '42%');
  });

  it('valueLabel menggantikan teks nilai (dibacakan DAN ditampilkan)', () => {
    render(<ProgressBar label="Merender" value={42} valueLabel="Merender 42%, sisa ±1 menit" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Merender 42%, sisa ±1 menit');
    expect(screen.getAllByText('Merender 42%, sisa ±1 menit').length).toBeGreaterThan(0);
  });

  it('indeterminate: tanpa aria-valuenow', () => {
    render(<ProgressBar label="Menyiapkan" isIndeterminate />);
    expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
  });

  it('rentang kustom: min/max dihormati', () => {
    render(<ProgressBar label="Adegan" value={3} minValue={0} maxValue={6} valueLabel="Adegan 3 dari 6" />);
    const p = screen.getByRole('progressbar');
    expect(p).toHaveAttribute('aria-valuemax', '6');
    expect(p).toHaveAttribute('aria-valuenow', '3');
  });

  it('batang dan cincin: lebar/offset mengikuti persentase; visual disembunyikan dari pembaca layar', () => {
    const { container, rerender } = render(<ProgressBar label="A" value={25} />);
    expect(container.querySelector('[style*="width: 25%"]')).not.toBeNull();
    rerender(<ProgressBar label="A" value={50} variant="ring" />);
    const ring = container.querySelectorAll('svg circle')[1]!;
    const c = 2 * Math.PI * 18;
    expect(Number(ring.getAttribute('stroke-dashoffset'))).toBeCloseTo(c * 0.5, 3);
    expect(container.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('lolos axe: batang, cincin, indeterminate', async () => {
    const { container } = render(
      <div>
        <ProgressBar label="Satu" value={10} />
        <ProgressBar label="Dua" value={80} variant="ring" />
        <ProgressBar label="Tiga" isIndeterminate />
      </div>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
