import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { Button, type ButtonVariant } from './Button';

const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'tertiary', 'ghost', 'danger'];

describe('Button', () => {
  it('Tab memfokus dan Enter / Spasi menekan', async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(<Button onPress={onPress}>Buat storyboard</Button>);
    await user.tab();
    expect(screen.getByRole('button', { name: 'Buat storyboard' })).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('nonaktif: tidak bisa difokus dan tidak menekan', async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    render(<Button isDisabled onPress={onPress}>Kirim</Button>);
    await user.tab();
    await user.click(screen.getByRole('button'));
    expect(screen.getByRole('button')).toBeDisabled();
    expect(onPress).not.toHaveBeenCalled();
  });

  it('memuat: aria-busy, aksi ditahan tetapi fokus tetap, label terbaca, spinner disembunyikan dari pembaca layar', async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    const { container } = render(<Button isLoading onPress={onPress}>Membuat…</Button>);
    const b = screen.getByRole('button', { name: 'Membuat…' });
    expect(b).toHaveAttribute('aria-busy', 'true');
    expect(b).toHaveAttribute('aria-disabled', 'true');
    await user.tab();
    expect(b).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.click(b);
    expect(onPress).not.toHaveBeenCalled();
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('tanpa isLoading tidak ada aria-busy', () => {
    render(<Button>Simpan</Button>);
    expect(screen.getByRole('button')).not.toHaveAttribute('aria-busy');
  });

  it.each(VARIANTS)('varian %s lolos axe (juga nonaktif dan memuat)', async (variant) => {
    const { container } = render(
      <div>
        <Button variant={variant}>Normal</Button>
        <Button variant={variant} isDisabled>Nonaktif</Button>
        <Button variant={variant} isLoading>Memuat</Button>
      </div>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('ukuran sm/md/lg menghasilkan tinggi 32/40/48 px', () => {
    const { rerender } = render(<Button size="sm">A</Button>);
    expect(screen.getByRole('button').className).toContain('h-8');
    rerender(<Button size="md">A</Button>);
    expect(screen.getByRole('button').className).toContain('h-10');
    rerender(<Button size="lg">A</Button>);
    expect(screen.getByRole('button').className).toContain('h-12');
  });
});
