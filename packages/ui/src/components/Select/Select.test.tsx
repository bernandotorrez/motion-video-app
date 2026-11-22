import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { ComboBox, Select, type Option } from './Select';

const MODELS: Option[] = [
  { id: 'sonnet', label: 'Claude Sonnet', description: 'Seimbang' },
  { id: 'haiku', label: 'Claude Haiku', description: 'Hemat' },
  { id: 'opus', label: 'Claude Opus', description: 'Maksimal', isDisabled: true },
];

describe('Select', () => {
  it('tombol berlabel; Enter membuka daftar, panah memilih, Enter menetapkan, fokus kembali ke tombol', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    render(<Select label="Model AI" options={MODELS} placeholder="Pilih model" onSelectionChange={onSelectionChange} />);
    const trigger = screen.getByRole('button', { name: /Model AI/ });
    await user.tab();
    expect(trigger).toHaveFocus();
    await user.keyboard('{Enter}');
    const list = await screen.findByRole('listbox');
    expect(within(list).getAllByRole('option')).toHaveLength(3);
    // Membuka dengan Enter memfokus opsi pertama; ↓ pindah ke yang kedua.
    expect(screen.getByRole('option', { name: /Claude Sonnet/ })).toHaveFocus();
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onSelectionChange).toHaveBeenCalledWith('haiku');
    await vi.waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    // Fokus dikembalikan ke pemicu setelah popover keluar (asinkron).
    await vi.waitFor(() => expect(trigger).toHaveFocus());
    expect(trigger).toHaveTextContent('Claude Haiku');
  });

  it('Esc menutup tanpa mengubah pilihan', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    render(<Select label="Model AI" options={MODELS} placeholder="Pilih model" defaultSelectedKey="haiku" onSelectionChange={onSelectionChange} />);
    await user.tab();
    await user.keyboard('{Enter}');
    await screen.findByRole('listbox');
    await user.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    expect(onSelectionChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Model AI/ })).toHaveTextContent('Claude Haiku');
  });

  it('placeholder dari pemanggil tampil saat belum ada pilihan (bukan teks Inggris bawaan RAC)', () => {
    render(<Select label="Model AI" options={MODELS} placeholder="Pilih model" />);
    const t = screen.getByRole('button', { name: /Model AI/ });
    expect(t).toHaveTextContent('Pilih model');
    expect(t).not.toHaveTextContent('Select an item');
  });

  it('opsi nonaktif tidak bisa dipilih; deskripsi opsi tampil', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    render(<Select label="Model AI" options={MODELS} placeholder="Pilih model" onSelectionChange={onSelectionChange} />);
    await user.click(screen.getByRole('button', { name: /Model AI/ }));
    const opus = await screen.findByRole('option', { name: /Claude Opus/ });
    expect(opus).toHaveAttribute('aria-disabled', 'true');
    await user.click(opus);
    expect(onSelectionChange).not.toHaveBeenCalled();
    expect(screen.getByRole('option', { name: /Claude Haiku/ })).toHaveTextContent('Hemat');
  });

  it('terkendali: selectedKey menentukan teks tombol', () => {
    render(<Select label="Model AI" options={MODELS} placeholder="Pilih model" selectedKey="opus" />);
    expect(screen.getByRole('button', { name: /Model AI/ })).toHaveTextContent('Claude Opus');
  });

  it('galat: pesan terhubung; lolos axe (tertutup, terbuka, galat)', async () => {
    const user = userEvent.setup();
    const { container, baseElement } = render(<Select label="Model AI" options={MODELS} placeholder="Pilih model" errorMessage="Pilih model dulu" />);
    expect(screen.getByText('Pilih model dulu')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
    await user.click(screen.getByRole('button', { name: /Model AI/ }));
    await screen.findByRole('listbox');
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});

describe('ComboBox', () => {
  it('mengetik menyaring daftar; panah + Enter memilih', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    render(<ComboBox label="Font" options={MODELS} onSelectionChange={onSelectionChange} />);
    const input = screen.getByRole('combobox', { name: 'Font' });
    await user.click(input);
    await user.keyboard('hai');
    const list = await screen.findByRole('listbox');
    expect(within(list).getAllByRole('option').map((o) => o.textContent)).toEqual(['Claude HaikuHemat']);
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onSelectionChange).toHaveBeenCalledWith('haiku');
    expect(input).toHaveValue('Claude Haiku');
  });

  it('ArrowDown membuka daftar dari keyboard; Esc menutup', async () => {
    const user = userEvent.setup();
    render(<ComboBox label="Font" options={MODELS} />);
    await user.tab();
    await user.keyboard('{ArrowDown}');
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
  });

  it('tanpa hasil: daftar tidak tampil; lolos axe', async () => {
    const user = userEvent.setup();
    const { container } = render(<ComboBox label="Font" options={MODELS} />);
    await user.click(screen.getByRole('combobox'));
    await user.keyboard('zzz');
    expect(screen.queryByRole('option')).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('Select — tipe', () => {
  it('placeholder wajib di tingkat tipe', () => {
    // @ts-expect-error tanpa placeholder harus gagal dikompilasi
    const bad = <Select label="x" options={MODELS} />;
    expect(bad).toBeTruthy();
  });
});
