import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { createToastQueue, DEFAULT_TOAST_TIMEOUT } from './queue';
import { ToastRegion } from './Toast';

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

const setup = () => {
  const queue = createToastQueue();
  render(<ToastRegion queue={queue} aria-label="Notifikasi" closeLabel="Tutup notifikasi" />);
  return queue;
};

describe('createToastQueue', () => {
  it('hilang otomatis setelah 6 dtk; dengan aksi TIDAK hilang; timeout 0 tetap', () => {
    const q = createToastQueue();
    q.add({ title: 'a' });
    q.add({ title: 'b', action: { label: 'Batalkan', onPress: () => undefined } });
    q.add({ title: 'c', timeout: 0 });
    expect(q.getSnapshot()).toHaveLength(3);
    vi.advanceTimersByTime(DEFAULT_TOAST_TIMEOUT + 10);
    expect(q.getSnapshot().map((t) => t.title)).toEqual(['b', 'c']);
  });

  it('jeda menahan hitung mundur dan sisa waktu dilanjutkan', () => {
    const q = createToastQueue();
    const id = q.add({ title: 'a', timeout: 4000 });
    vi.advanceTimersByTime(3000);
    q.pause(id);
    vi.advanceTimersByTime(60_000);
    expect(q.getSnapshot()).toHaveLength(1);
    q.resume(id);
    vi.advanceTimersByTime(999);
    expect(q.getSnapshot()).toHaveLength(1);
    vi.advanceTimersByTime(1200);
    expect(q.getSnapshot()).toHaveLength(0);
  });

  it('batas tampilan: melebihi max membuang yang tertua', () => {
    const q = createToastQueue({ max: 2 });
    q.add({ title: '1', timeout: 0 });
    q.add({ title: '2', timeout: 0 });
    q.add({ title: '3', timeout: 0 });
    expect(q.getSnapshot().map((t) => t.title)).toEqual(['2', '3']);
  });

  it('close/clear, langganan dan snapshot stabil bila tidak berubah', () => {
    const q = createToastQueue();
    const seen = vi.fn();
    const off = q.subscribe(seen);
    const id = q.add({ title: 'a', timeout: 0 });
    const snap = q.getSnapshot();
    q.close('tidak-ada');
    expect(q.getSnapshot()).toBe(snap);
    q.close(id);
    expect(q.getSnapshot()).toEqual([]);
    q.add({ title: 'b', timeout: 0 });
    q.clear();
    expect(q.getSnapshot()).toEqual([]);
    off();
    const calls = seen.mock.calls.length;
    q.add({ title: 'c', timeout: 0 });
    expect(seen.mock.calls.length).toBe(calls);
  });
});

describe('toast beraksi dengan kedaluwarsa dan onClose (dasar undo hapus)', () => {
  it('timeout eksplisit pada toast beraksi dihormati; onClose melapor alasan yang tepat', () => {
    const q = createToastQueue();
    const reasons: string[] = [];
    const log = (name: string) => (r: string) => reasons.push(`${name}:${r}`);
    q.add({ title: 'a', action: { label: 'Batalkan', onPress: () => undefined }, timeout: 3000, onClose: log('a') });
    const b = q.add({ title: 'b', timeout: 0, onClose: log('b') });
    q.add({ title: 'c', timeout: 0, action: { label: 'x', onPress: () => undefined }, onClose: log('c') });
    vi.advanceTimersByTime(3100);
    expect(reasons).toEqual(['a:timeout']);
    q.close(b);
    q.clear();
    expect(reasons).toEqual(['a:timeout', 'b:dismissed', 'c:dismissed']);
  });

  it('menekan aksi menutup dengan alasan "action"; melebihi max menutup yang tertua sebagai "dismissed"', () => {
    const q = createToastQueue({ max: 1 });
    const reasons: string[] = [];
    q.add({ title: '1', timeout: 0, onClose: (r) => reasons.push(`1:${r}`) });
    q.add({ title: '2', timeout: 0, onClose: (r) => reasons.push(`2:${r}`) });
    expect(reasons).toEqual(['1:dismissed']);
    q.close('toast-2', 'action');
    expect(reasons).toEqual(['1:dismissed', '2:action']);
  });

  it('di wilayah: tombol aksi melapor "action"; kedaluwarsa melapor "timeout"', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const q = setup();
    const reasons: string[] = [];
    act(() => void q.add({ title: 'Proyek dihapus', action: { label: 'Batalkan', onPress: () => undefined }, timeout: 8000, onClose: (r) => reasons.push(r) }));
    await user.click(screen.getByRole('button', { name: 'Batalkan' }));
    expect(reasons).toEqual(['action']);
    act(() => void q.add({ title: 'Lain', timeout: 2000, onClose: (r) => reasons.push(r) }));
    act(() => void vi.advanceTimersByTime(2500));
    expect(reasons).toEqual(['action', 'timeout']);
  });
});

describe('ToastRegion', () => {
  it('wilayah bernama berisi live region status (sopan) dan alert (galat) yang SELALU terpasang', () => {
    setup();
    expect(screen.getByRole('region', { name: 'Notifikasi' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('info/sukses masuk ke status; galat masuk ke alert', () => {
    const q = setup();
    act(() => {
      q.add({ kind: 'success', title: 'Tersimpan', timeout: 0 });
      q.add({ kind: 'error', title: 'Gagal menyimpan', description: 'Disk penuh', timeout: 0 });
    });
    expect(within(screen.getByRole('status')).getByText('Tersimpan')).toBeInTheDocument();
    expect(within(screen.getByRole('alert')).getByText('Gagal menyimpan')).toBeInTheDocument();
    expect(within(screen.getByRole('alert')).getByText('Disk penuh')).toBeInTheDocument();
  });

  it('aksi: tombol memanggil handler lalu menutup toast', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const q = setup();
    const onPress = vi.fn();
    act(() => void q.add({ title: 'Adegan dihapus', action: { label: 'Batalkan', onPress } }));
    await user.click(screen.getByRole('button', { name: 'Batalkan' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Adegan dihapus')).toBeNull();
  });

  it('tombol tutup (bernama) dan Esc pada toast yang difokus menutupnya', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const q = setup();
    act(() => {
      q.add({ title: 'Satu', timeout: 0 });
      q.add({ title: 'Dua', timeout: 0 });
    });
    const closes = screen.getAllByRole('button', { name: 'Tutup notifikasi' });
    await user.click(closes[0]!);
    expect(screen.queryByText('Satu')).toBeNull();
    await user.tab();
    await user.keyboard('{Escape}');
    expect(screen.queryByText('Dua')).toBeNull();
  });

  it('fokus di dalam toast menjeda hitung mundur; keluar fokus melanjutkan', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const q = setup();
    act(() => void q.add({ title: 'Baca aku', timeout: 3000 }));
    await user.tab();
    act(() => void vi.advanceTimersByTime(20_000));
    expect(screen.getByText('Baca aku')).toBeInTheDocument();
    await user.tab();
    act(() => void vi.advanceTimersByTime(5000));
    expect(screen.queryByText('Baca aku')).toBeNull();
  });

  it('lolos axe: kosong dan berisi semua jenis', async () => {
    const q = setup();
    expect(await axe(document.body)).toHaveNoViolations();
    act(() => {
      q.add({ kind: 'info', title: 'Info', timeout: 0 });
      q.add({ kind: 'success', title: 'Sukses', timeout: 0 });
      q.add({ kind: 'error', title: 'Galat', description: 'Rinci', timeout: 0, action: { label: 'Coba lagi', onPress: () => undefined } });
    });
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
