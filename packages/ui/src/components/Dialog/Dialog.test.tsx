import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { Button } from '../Button/Button';
import { AlertDialog, Dialog } from './Dialog';

describe('Dialog', () => {
  const setup = (props: Partial<Parameters<typeof Dialog>[0]> = {}) =>
    render(
      <div>
        <Dialog trigger={<Button>Buka pengaturan</Button>} title="Pengaturan proyek" {...props}>
          {(close) => (
            <>
              <input aria-label="Nama" />
              <Button onPress={close}>Selesai</Button>
            </>
          )}
        </Dialog>
        <button type="button">Di luar</button>
      </div>,
    );

  it('terbuka dari pemicu; bernama dari judul; fokus pindah ke dalam', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Buka pengaturan' }));
    const dialog = await screen.findByRole('dialog', { name: 'Pengaturan proyek' });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it('fokus TERKUNCI: Tab berputar di dalam dialog, tidak keluar ke halaman', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Buka pengaturan' }));
    const dialog = await screen.findByRole('dialog');
    for (let i = 0; i < 6; i++) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });

  it('Esc menutup dan fokus KEMBALI ke pemicu', async () => {
    const user = userEvent.setup();
    setup();
    const trigger = screen.getByRole('button', { name: 'Buka pengaturan' });
    await user.click(trigger);
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await vi.waitFor(() => expect(trigger).toHaveFocus());
  });

  it('tombol di dalam bisa menutup lewat close(); fokus kembali', async () => {
    const user = userEvent.setup();
    setup();
    const trigger = screen.getByRole('button', { name: 'Buka pengaturan' });
    await user.click(trigger);
    await user.click(await screen.findByRole('button', { name: 'Selesai' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await vi.waitFor(() => expect(trigger).toHaveFocus());
  });

  it('klik di luar menutup bila isDismissable (bawaan) dan TIDAK bila dimatikan', async () => {
    const user = userEvent.setup();
    const a = setup();
    await user.click(screen.getByRole('button', { name: 'Buka pengaturan' }));
    await screen.findByRole('dialog');
    await user.click(document.body);
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    a.unmount();
    setup({ isDismissable: false });
    await user.click(screen.getByRole('button', { name: 'Buka pengaturan' }));
    await screen.findByRole('dialog');
    await user.click(document.body);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('terkendali: isOpen + onOpenChange', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Dialog isOpen title="Terkendali" onOpenChange={onOpenChange}>
        <p>Isi</p>
      </Dialog>,
    );
    expect(await screen.findByRole('dialog', { name: 'Terkendali' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('ukuran sm/md/lg menentukan lebar maksimum', async () => {
    const user = userEvent.setup();
    const { unmount } = setup({ size: 'lg' });
    await user.click(screen.getByRole('button', { name: 'Buka pengaturan' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.closest('[class*="max-w-"]')?.className).toContain('max-w-[800px]');
    unmount();
  });

  it('lolos axe saat terbuka', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Buka pengaturan' }));
    await screen.findByRole('dialog');
    expect(await axe(document.body)).toHaveNoViolations();
  });
});

describe('AlertDialog', () => {
  const setup = (variant: 'primary' | 'danger', onConfirm = vi.fn()) => {
    render(
      <AlertDialog trigger={<Button>Hapus</Button>} title="Hapus proyek?" confirmLabel="Hapus" cancelLabel="Batal" variant={variant} onConfirm={onConfirm}>
        Proyek dipindahkan ke tempat sampah dan bisa dipulihkan.
      </AlertDialog>,
    );
    return onConfirm;
  };

  it('role=alertdialog dengan nama dari judul', async () => {
    const user = userEvent.setup();
    setup('danger');
    await user.click(screen.getByRole('button', { name: 'Hapus' }));
    const d = await screen.findByRole('alertdialog', { name: 'Hapus proyek?' });
    expect(within(d).getByText(/dipulihkan/)).toBeInTheDocument();
  });

  it('merusak: fokus awal di Batal, jadi Enter tidak menghapus; klik Hapus mengonfirmasi dan menutup', async () => {
    const user = userEvent.setup();
    const onConfirm = setup('danger');
    await user.click(screen.getByRole('button', { name: 'Hapus' }));
    const d = await screen.findByRole('alertdialog');
    expect(within(d).getByRole('button', { name: 'Batal' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onConfirm).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });

  it('konfirmasi biasa: fokus awal di tombol konfirmasi', async () => {
    const user = userEvent.setup();
    const onConfirm = setup('primary');
    await user.click(screen.getByRole('button', { name: 'Hapus' }));
    const d = await screen.findByRole('alertdialog');
    expect(within(d).getByRole('button', { name: 'Hapus' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('klik di luar TIDAK menutup; Esc menutup dan fokus kembali ke pemicu', async () => {
    const user = userEvent.setup();
    setup('danger');
    const trigger = screen.getByRole('button', { name: 'Hapus' });
    await user.click(trigger);
    await screen.findByRole('alertdialog');
    await user.click(document.body);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    // Klik di jsdom melepas fokus ke body; Esc harus tetap bisa dipakai begitu fokus kembali ke dalam dialog.
    await user.tab();
    expect(screen.getByRole('alertdialog')).toContainElement(document.activeElement as HTMLElement);
    await user.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await vi.waitFor(() => expect(trigger).toHaveFocus());
  });

  it('lolos axe', async () => {
    const user = userEvent.setup();
    setup('danger');
    await user.click(screen.getByRole('button', { name: 'Hapus' }));
    await screen.findByRole('alertdialog');
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
