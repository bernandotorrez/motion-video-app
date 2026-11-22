import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { Card } from './Card';

describe('Card', () => {
  it('statis: bukan kontrol (tidak fokusable); bernama bila diberi aria-label', () => {
    render(
      <div>
        <Card>
          <h3>Judul</h3>
        </Card>
        <Card aria-label="Ringkasan">isi</Card>
      </div>,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('group', { name: 'Ringkasan' })).toBeInTheDocument();
  });

  it('interaktif: SATU tombol utuh; Enter dan Spasi menekan', async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(
      <Card onPress={onPress}>
        <span>Proyek langit biru</span>
      </Card>,
    );
    const b = screen.getByRole('button', { name: /Proyek langit biru/ });
    await user.tab();
    expect(b).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('kartu pilihan: aria-pressed berubah dan onSelectedChange dipanggil', async () => {
    const user = userEvent.setup();
    const onSelectedChange = vi.fn();
    render(
      <Card isSelected={false} onSelectedChange={onSelectedChange}>
        <span>Tema kartun</span>
      </Card>,
    );
    const b = screen.getByRole('button', { name: /Tema kartun/ });
    expect(b).toHaveAttribute('aria-pressed', 'false');
    await user.click(b);
    expect(onSelectedChange).toHaveBeenCalledWith(true);
  });

  it('varian menentukan gaya; krem memakai warna teks khusus krem (kontras di atas krem)', () => {
    const { container, rerender } = render(<Card variant="cream">x</Card>);
    expect(container.firstElementChild!.className).toContain('text-ui-ink-on-cream');
    rerender(<Card variant="featured">x</Card>);
    expect(container.firstElementChild!.className).toContain('border-ui-accent');
  });

  it('lolos axe: statis, interaktif, pilihan, tiga varian', async () => {
    const { container } = render(
      <div>
        <Card variant="sticker">Satu</Card>
        <Card variant="cream" onPress={() => undefined}>Dua</Card>
        <Card variant="featured" isSelected onSelectedChange={() => undefined}>Tiga</Card>
      </div>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
