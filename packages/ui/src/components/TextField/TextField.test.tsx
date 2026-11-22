import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { TextArea, TextField } from './TextField';

describe('TextField', () => {
  it('label terhubung ke input, bisa diketik, onChange dipanggil', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TextField label="Judul proyek" onChange={onChange} />);
    const input = screen.getByLabelText('Judul proyek');
    await user.click(input);
    await user.keyboard('Langit');
    expect(input).toHaveValue('Langit');
    expect(onChange).toHaveBeenLastCalledWith('Langit');
  });

  it('deskripsi dihubungkan lewat aria-describedby', () => {
    render(<TextField label="Nama" description="Tampil di Beranda" />);
    const input = screen.getByLabelText('Nama');
    const id = input.getAttribute('aria-describedby')!;
    expect(document.getElementById(id.split(' ')[0]!)).toHaveTextContent('Tampil di Beranda');
  });

  it('errorMessage → aria-invalid + pesan terhubung (bukan hanya warna)', () => {
    render(<TextField label="Email" errorMessage="Format email salah" />);
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    const described = input.getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)?.textContent).join(' ');
    expect(described).toContain('Format email salah');
  });

  it('nonaktif dan hanya-baca', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <TextField label="A" isDisabled defaultValue="x" />
        <TextField label="B" isReadOnly defaultValue="y" />
      </div>,
    );
    expect(screen.getByLabelText('A')).toBeDisabled();
    const ro = screen.getByLabelText('B');
    await user.click(ro);
    await user.keyboard('zzz');
    expect(ro).toHaveValue('y');
  });

  it('placeholder bukan pengganti label (label tetap ada) dan ukuran lg lebih tinggi', () => {
    render(<TextField label="Cari" placeholder="Ketik…" size="lg" />);
    const input = screen.getByLabelText('Cari');
    expect(input).toHaveAttribute('placeholder', 'Ketik…');
    expect(input.className).toContain('min-h-12');
  });

  it('lolos axe: normal, deskripsi, galat, nonaktif', async () => {
    const { container } = render(
      <div>
        <TextField label="Satu" />
        <TextField label="Dua" description="Bantuan" />
        <TextField label="Tiga" errorMessage="Salah" />
        <TextField label="Empat" isDisabled />
      </div>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('TextArea', () => {
  it('Enter membuat baris baru; label terhubung; rows dihormati', async () => {
    const user = userEvent.setup();
    render(<TextArea label="Brief" rows={6} />);
    const area = screen.getByLabelText('Brief');
    expect(area.tagName).toBe('TEXTAREA');
    expect(area).toHaveAttribute('rows', '6');
    await user.click(area);
    await user.keyboard('baris1{Enter}baris2');
    expect(area).toHaveValue('baris1\nbaris2');
  });

  it('galat dan lolos axe', async () => {
    const { container } = render(<TextArea label="Brief" errorMessage="Terlalu pendek" />);
    expect(screen.getByLabelText('Brief')).toHaveAttribute('aria-invalid', 'true');
    expect(await axe(container)).toHaveNoViolations();
  });
});
