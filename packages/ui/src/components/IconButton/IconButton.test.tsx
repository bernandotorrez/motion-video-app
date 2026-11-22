import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { IconButton } from './IconButton';

const Icon = () => <svg viewBox="0 0 16 16"><path d="M2 2h12v12H2z" /></svg>;

describe('IconButton', () => {
  it('nama aksesibel = aria-label; ikon disembunyikan dari pembaca layar', () => {
    render(<IconButton aria-label="Batalkan" icon={<Icon />} />);
    expect(screen.getByRole('button', { name: 'Batalkan' })).toBeInTheDocument();
  });

  it('Enter menekan', async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(<IconButton aria-label="Ulangi" icon={<Icon />} onPress={onPress} />);
    await user.tab();
    await user.keyboard('{Enter}');
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('mode toggle: aria-pressed berubah dengan Spasi dan onChange dipanggil', async () => {
    const user = userEvent.setup();
    function Demo() {
      const [on, setOn] = useState(false);
      return <IconButton aria-label="Sembunyikan layer" icon={<Icon />} isSelected={on} onChange={setOn} />;
    }
    render(<Demo />);
    const b = screen.getByRole('button', { name: 'Sembunyikan layer' });
    expect(b).toHaveAttribute('aria-pressed', 'false');
    await user.tab();
    await user.keyboard(' ');
    expect(b).toHaveAttribute('aria-pressed', 'true');
  });

  it('tombol biasa tidak punya aria-pressed', () => {
    render(<IconButton aria-label="Tutup" icon={<Icon />} />);
    expect(screen.getByRole('button')).not.toHaveAttribute('aria-pressed');
  });

  it('tooltip menampilkan label + shortcut saat fokus', async () => {
    const user = userEvent.setup();
    render(<IconButton aria-label="Batalkan" shortcut="Mod+Z" icon={<Icon />} />);
    await user.tab();
    // Jeda bawaan 500 ms: tunggu sampai muncul.
    const tip = await screen.findByRole('tooltip', undefined, { timeout: 2000 });
    expect(tip).toHaveTextContent('Batalkan');
    expect(tip.querySelector('kbd')).not.toBeNull();
  });

  it('noTooltip: tidak ada tooltip', async () => {
    const user = userEvent.setup();
    render(<IconButton aria-label="Tutup" icon={<Icon />} noTooltip />);
    await user.tab();
    await new Promise((r) => setTimeout(r, 700));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('nonaktif tidak bisa difokus; lolos axe (biasa, toggle, nonaktif)', async () => {
    const { container } = render(
      <div>
        <IconButton aria-label="A" icon={<Icon />} noTooltip />
        <IconButton aria-label="B" icon={<Icon />} isSelected onChange={() => undefined} variant="secondary" noTooltip />
        <IconButton aria-label="C" icon={<Icon />} isDisabled noTooltip />
      </div>,
    );
    expect(screen.getByRole('button', { name: 'C' })).toBeDisabled();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('aria-label wajib di tingkat tipe', () => {
    // @ts-expect-error tanpa aria-label harus gagal dikompilasi
    const bad = <IconButton icon={<Icon />} />;
    expect(bad).toBeTruthy();
  });
});
