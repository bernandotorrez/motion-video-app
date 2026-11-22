import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { Button } from '../Button/Button';
import { Menu, type MenuEntry } from './Menu';

const ITEMS: MenuEntry[] = [
  { id: 'rename', label: 'Ganti nama' },
  { id: 'duplicate', label: 'Duplikat', shortcut: 'Mod+D' },
  { id: 'archive', label: 'Arsipkan', isDisabled: true },
  { id: 'delete', label: 'Hapus', isDanger: true, separatorBefore: true },
];

const setup = (onAction = vi.fn()) => {
  render(<Menu trigger={<Button>Aksi proyek</Button>} aria-label="Aksi proyek" items={ITEMS} onAction={onAction} />);
  return onAction;
};

describe('Menu', () => {
  it('Enter membuka, ↓ memindah, Enter memilih; onAction menerima id; menu tertutup dan fokus kembali', async () => {
    const user = userEvent.setup();
    const onAction = setup();
    const trigger = screen.getByRole('button', { name: 'Aksi proyek' });
    await user.tab();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('menu', { name: 'Aksi proyek' })).toBeInTheDocument();
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onAction).toHaveBeenCalledWith('duplicate');
    await vi.waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await vi.waitFor(() => expect(trigger).toHaveFocus());
  });

  it('item nonaktif dilewati panah dan tidak memicu aksi; pemisah dirender', async () => {
    const user = userEvent.setup();
    const onAction = setup();
    await user.click(screen.getByRole('button', { name: 'Aksi proyek' }));
    await screen.findByRole('menu');
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(expect.arrayContaining(['Ganti nama', 'Hapus']));
    expect(screen.getByRole('separator')).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Arsipkan' }));
    expect(onAction).not.toHaveBeenCalled();
  });

  it('typeahead: mengetik "H" memfokus "Hapus"', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Aksi proyek' }));
    await screen.findByRole('menu');
    await user.keyboard('h');
    expect(screen.getByRole('menuitem', { name: 'Hapus' })).toHaveFocus();
  });

  it('Esc menutup tanpa aksi dan mengembalikan fokus', async () => {
    const user = userEvent.setup();
    const onAction = setup();
    const trigger = screen.getByRole('button', { name: 'Aksi proyek' });
    await user.click(trigger);
    await screen.findByRole('menu');
    await user.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(onAction).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(trigger).toHaveFocus());
  });

  it('pintasan diumumkan lewat aria-keyshortcuts (Mod → Control); tampilan Kbd dekoratif dan nama item tetap = label', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Aksi proyek' }));
    await screen.findByRole('menu');
    const item = screen.getByRole('menuitem', { name: 'Duplikat' });
    expect(item).toHaveAttribute('aria-keyshortcuts', 'Control+D');
    expect(item.querySelector('kbd')).toHaveAttribute('aria-hidden', 'true');
  });

  it('pintasan tampil di item sebagai Kbd; lolos axe saat terbuka', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Aksi proyek' }));
    await screen.findByRole('menu');
    expect(screen.getByRole('menuitem', { name: 'Duplikat' }).querySelector('kbd')).not.toBeNull();
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
