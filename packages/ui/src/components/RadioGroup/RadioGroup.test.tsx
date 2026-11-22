import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { RadioGroup } from './RadioGroup';

const OPTIONS = [
  { value: 'balanced', label: 'Seimbang', description: 'Default, biaya terjangkau' },
  { value: 'economy', label: 'Hemat' },
  { value: 'max', label: 'Maksimal', isDisabled: true },
  { value: 'extra', label: 'Ekstra' },
];

describe('RadioGroup', () => {
  it('grup bernama; panah memindah SEKALIGUS memilih, melewati opsi nonaktif', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<RadioGroup label="Mode kualitas" options={OPTIONS} defaultValue="balanced" onChange={onChange} />);
    expect(screen.getByRole('radiogroup', { name: 'Mode kualitas' })).toBeInTheDocument();
    await user.tab();
    expect(screen.getByRole('radio', { name: /Seimbang/ })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: 'Hemat' })).toBeChecked();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: 'Ekstra' })).toBeChecked();
    expect(onChange).toHaveBeenLastCalledWith('extra');
  });

  it('Tab keluar dari grup dalam satu langkah (hanya satu radio di tab order)', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <RadioGroup label="Mode" options={OPTIONS} defaultValue="economy" />
        <button type="button">Sesudah</button>
      </div>,
    );
    await user.tab();
    expect(screen.getByRole('radio', { name: 'Hemat' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Sesudah' })).toHaveFocus();
  });

  it('deskripsi opsi tampil; galat: aria-invalid dan pesan', () => {
    render(<RadioGroup label="Mode" options={OPTIONS} errorMessage="Pilih salah satu" />);
    expect(screen.getByText('Default, biaya terjangkau')).toBeInTheDocument();
    expect(screen.getByRole('radiogroup')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Pilih salah satu')).toBeInTheDocument();
  });

  it('opsi nonaktif tidak bisa dipilih lewat klik', async () => {
    const user = userEvent.setup();
    render(<RadioGroup label="Mode" options={OPTIONS} />);
    await user.click(screen.getByText('Maksimal'));
    expect(screen.getByRole('radio', { name: 'Maksimal' })).not.toBeChecked();
  });

  it('lolos axe', async () => {
    const { container } = render(<RadioGroup label="Mode" description="Pilih kualitas" options={OPTIONS} defaultValue="balanced" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
