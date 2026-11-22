import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { ColorPicker, type Swatch } from './ColorPicker';
import { contrastRatio, hexToRgb } from './contrast';

const SWATCHES: Swatch[] = [
  { id: 'ink', name: 'Tinta', hex: '#F4EBD0' },
  { id: 'accent', name: 'Aksen', hex: '#FF9A52' },
  { id: 'danger', name: 'Bahaya', hex: '#B3261E' },
];
const contrastLabel = (ratio: number, ok: boolean) => `Kontras ${ratio.toFixed(1)}:1 — ${ok ? 'lolos' : 'terlalu rendah'}`;
const common = { label: 'Warna teks', swatches: SWATCHES, background: '#0B1433', contrastLabel, invalidMessage: 'Heks tidak valid', hexLabel: 'Kode warna', swatchesLabel: 'Warna tema' };

function Demo({ initial = '#F4EBD0', onChange }: { initial?: string; onChange?: (hex: string) => void }) {
  const [v, setV] = useState(initial);
  return (
    <ColorPicker
      {...common}
      value={v}
      onChange={(h) => {
        setV(h);
        onChange?.(h);
      }}
    />
  );
}

describe('contrastRatio (rumus WCAG, setara dengan tabel acuan)', () => {
  it('hitam/putih = 21; #777777 di putih ≈ 4,48 (gagal AA); sama = 1', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
    expect(contrastRatio('#123456', '#123456')).toBeCloseTo(1, 5);
  });
  it('simetris, mendukung #RGB dan tanpa #; hex rusak → undefined', () => {
    expect(contrastRatio('#fff', '#000')).toBeCloseTo(21, 5);
    expect(contrastRatio('FFFFFF', '000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#abc', '#123')).toBe(contrastRatio('#123', '#abc'));
    expect(contrastRatio('#xyz', '#000')).toBeUndefined();
    expect(hexToRgb('#12')).toBeUndefined();
  });
  it('white pada #333 = 12,63; #555 di hitam = 2,82 (tabel acuan)', () => {
    expect(contrastRatio('#FFFFFF', '#333333')).toBeCloseTo(12.63, 2);
    expect(contrastRatio('#555555', '#000000')).toBeCloseTo(2.82, 2);
  });
});

describe('ColorPicker', () => {
  it('indikator kontras: teks + ikon (bukan hanya warna); lolos / tidak lolos mengikuti ambang', () => {
    const { rerender } = render(<ColorPicker {...common} value="#F4EBD0" onChange={() => undefined} />);
    const ok = screen.getByText(/Kontras .*lolos/);
    expect(ok.getAttribute('data-passes')).toBe('true');
    rerender(<ColorPicker {...common} value="#1F2F66" onChange={() => undefined} />);
    const bad = screen.getByText(/terlalu rendah/);
    expect(bad.getAttribute('data-passes')).toBe('false');
    expect(bad.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });

  it('ambang kustom: kontras sedang lolos untuk teks besar (3) tetapi tidak untuk teks normal (4,5)', () => {
    const grey = '#8A8A8A';
    const { rerender } = render(<ColorPicker {...common} background="#000000" value={grey} minRatio={4.5} onChange={() => undefined} />);
    expect(screen.getByText(/Kontras/).getAttribute('data-passes')).toBe('true');
    rerender(<ColorPicker {...common} background="#FFFFFF" value={grey} minRatio={4.5} onChange={() => undefined} />);
    expect(screen.getByText(/Kontras/).getAttribute('data-passes')).toBe('false');
    rerender(<ColorPicker {...common} background="#FFFFFF" value={grey} minRatio={3} onChange={() => undefined} />);
    expect(screen.getByText(/Kontras/).getAttribute('data-passes')).toBe('true');
  });

  it('swatch: bernama, bisa dipilih dengan keyboard (panah + Spasi/Enter); onChange menerima hex', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Demo onChange={onChange} />);
    expect(screen.getByRole('listbox', { name: 'Warna tema' })).toBeInTheDocument();
    expect(screen.getAllByRole('option').map((o) => o.getAttribute('aria-label'))).toEqual(['Tinta', 'Aksen', 'Bahaya']);
    await user.tab();
    await user.keyboard('{ArrowRight}{Enter}');
    expect(onChange).toHaveBeenLastCalledWith('#FF9A52');
  });

  it('kolom heks: mengetik warna sah memanggil onChange; indikator ikut berubah', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Demo onChange={onChange} />);
    const field = screen.getByRole('textbox', { name: 'Kode warna' });
    await user.click(field);
    await user.keyboard('{Control>}a{/Control}#112233{Enter}');
    expect(onChange).toHaveBeenLastCalledWith('#112233');
    expect(screen.getByText(/terlalu rendah/)).toBeInTheDocument();
  });

  it('lolos axe', async () => {
    const { container } = render(<Demo />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
