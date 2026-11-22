import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { ChangeChip } from './ChangeChip';

const props = { label: 'Diterapkan: 1 perubahan pada Judul', undoLabel: 'Batalkan', viewLabel: 'Lihat', undoneLabel: 'Dibatalkan' };

describe('ChangeChip', () => {
  it('menampilkan ringkasan, Batalkan dan Lihat sebagai tombol', async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    const onView = vi.fn();
    render(<ChangeChip {...props} onUndo={onUndo} onView={onView} />);
    expect(screen.getByText('Diterapkan: 1 perubahan pada Judul')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Batalkan' }));
    await user.click(screen.getByRole('button', { name: 'Lihat' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onView).toHaveBeenCalledTimes(1);
  });
  it('setelah dibatalkan: status berupa teks dan Batalkan nonaktif', () => {
    render(<ChangeChip {...props} undone onUndo={() => undefined} />);
    expect(screen.getByText('Dibatalkan')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Batalkan' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Lihat' })).not.toBeInTheDocument();
  });
  it('dapat dioperasikan dengan keyboard dan lolos axe', async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    const { container } = render(<ChangeChip {...props} onUndo={onUndo} onView={() => undefined} />);
    await user.tab();
    await user.keyboard('{Enter}');
    expect(onUndo).toHaveBeenCalled();
    expect(await axe(container)).toHaveNoViolations();
  });
});
