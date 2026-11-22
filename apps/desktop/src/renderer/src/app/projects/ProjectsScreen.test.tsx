// @vitest-environment jsdom
import '../testSetup';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { toastQueue } from '@gerak/ui';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from '../../../../../../../packages/ui/src/test-utils';
import { Settings } from '@gerak/ipc-contract';
import { createI18n } from '../../i18n';
import { installBridge, ipcError } from '../onboarding/testBridge';
import { appRoutes } from '../routes';
import { uiStore } from '../uiStore';

const asp = ['9:16', '16:9', '1:1', '4:5'] as const;
const make = (n: number, over: Partial<{ title: string; aspect: string; durationSec: number }> = {}) => ({
  id: `p${n}`, title: over.title ?? `Proyek ${String(n).padStart(3, '0')}`, aspect: over.aspect ?? asp[n % 4]!, durationSec: over.durationSec ?? 10 + n, themeId: 'flat-2d',
  createdAt: new Date(2026, 0, 1 + (n % 28)).toISOString(), updatedAt: new Date(2026, 5, 1, 0, n).toISOString(),
});

async function setup(projects: unknown[], handlers: Record<string, (i: unknown) => unknown> = {}) {
  let list = [...projects] as ReturnType<typeof make>[];
  const bridge = installBridge({
    'settings:get': () => Settings.parse({}),
    'project:list': () => list,
    'project:delete': (i) => { list = list.filter((p) => p.id !== (i as { id: string }).id); },
    'project:rename': (i) => { const { id, title } = i as { id: string; title: string }; list = list.map((p) => (p.id === id ? { ...p, title } : p)); return {}; },
    'project:duplicate': (i) => { const src = list.find((p) => p.id === (i as { id: string }).id)!; list = [...list, { ...src, id: `${src.id}-salinan`, title: `${src.title} (salinan)` }]; return {}; },
    ...handlers,
  });
  const i18n = await createI18n('id');
  const router = createMemoryRouter(appRoutes({ onboarding: false }), { initialEntries: ['/projects'] });
  const view = render(
    <I18nextProvider i18n={i18n}>
      <RouterProvider router={router} />
    </I18nextProvider>,
  );
  await screen.findByRole('heading', { level: 1, name: 'Proyek' });
  return { ...bridge, router, container: view.container };
}

beforeEach(() => {
  toastQueue.clear();
  localStorage.clear();
  uiStore.set({ projectsView: 'grid' });
});

// Daftar proyek saja (rail navigasi juga memakai <li>).
const items = () => {
  const region = screen.queryByRole('region', { name: 'Daftar proyek' });
  return region ? within(region).queryAllByRole('listitem') : [];
};
const titles = () => items().map((li) => within(li).getAllByRole('button')[0]!.textContent ?? '');

describe('virtualisasi (AC: 500 proyek tetap ringan)', () => {
  it('500 proyek: hanya sebagian kecil dirender, jumlah total diumumkan, aria-setsize penuh', async () => {
    await setup(Array.from({ length: 500 }, (_, i) => make(i + 1)));
    await screen.findByText('500 proyek');
    expect(items().length).toBeGreaterThan(0);
    expect(items().length).toBeLessThan(60);
    expect(items()[0]).toHaveAttribute('aria-setsize', '500');
    expect(items()[0]).toHaveAttribute('aria-posinset', '1');
  });

  it('menggulir ke bawah merender item di ujung daftar dan melepas yang di atas', async () => {
    await setup(Array.from({ length: 500 }, (_, i) => make(i + 1)), {});
    await screen.findByText('500 proyek');
    const scroller = screen.getByTestId('project-scroller');
    const first = titles()[0]!;
    await act(async () => {
      Object.defineProperty(scroller, 'scrollTop', { value: 1_000_000, configurable: true });
      scroller.dispatchEvent(new Event('scroll'));
      await new Promise((r) => requestAnimationFrame(() => r(undefined)));
    });
    await waitFor(() => expect(titles()).not.toContain(first));
    expect(items().length).toBeLessThan(60);
    expect(items().at(-1)).toHaveAttribute('aria-posinset', '500');
  });

  it('daftar mengubah jumlah kolom ke satu baris per item (tampilan daftar)', async () => {
    const user = userEvent.setup();
    await setup(Array.from({ length: 30 }, (_, i) => make(i + 1)));
    await user.click(screen.getByRole('radio', { name: 'Daftar' }));
    expect(uiStore.getSnapshot().projectsView).toBe('list');
    const tops = new Set(items().map((li) => (li as HTMLElement).style.left));
    expect(tops.size).toBe(1);
  });
});

describe('cari, filter, sortir', () => {
  const data = [make(1, { title: 'Langit Biru', aspect: '9:16', durationSec: 30 }), make(2, { title: 'Sejarah Sriwijaya', aspect: '16:9', durationSec: 90 }), make(3, { title: 'Promo Kopi', aspect: '9:16', durationSec: 15 })];

  it('cari tanpa membedakan huruf besar/kecil; Hapus filter mengembalikan semua', async () => {
    const user = userEvent.setup();
    await setup(data);
    await user.type(screen.getByLabelText('Cari proyek'), 'sriwi');
    expect(titles().join('|')).toContain('Sejarah Sriwijaya');
    expect(items()).toHaveLength(1);
    expect(screen.getByText('1 proyek')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Cari proyek'));
    await user.type(screen.getByLabelText('Cari proyek'), 'tidak-ada-yang-cocok');
    expect(await screen.findByText('Tidak ada yang cocok')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hapus filter' }));
    expect(items()).toHaveLength(3);
  });

  it('filter rasio dan sortir (judul A–Z, durasi terpanjang)', async () => {
    const user = userEvent.setup();
    await setup(data);
    await user.click(screen.getByRole('button', { name: /Rasio/ }));
    await user.click(await screen.findByRole('option', { name: '16:9' }));
    expect(items()).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: /Rasio/ }));
    await user.click(await screen.findByRole('option', { name: 'Semua rasio' }));
    await user.click(screen.getByRole('button', { name: /Urutkan/ }));
    await user.click(await screen.findByRole('option', { name: 'Judul (A–Z)' }));
    expect(titles().map((t) => t.split(/\d/)[0]?.trim())).toEqual(expect.arrayContaining(['Langit Biru']));
    expect(items().map((li) => li.textContent?.slice(0, 5))).toEqual(['Langi', 'Promo', 'Sejar']);
    await user.click(screen.getByRole('button', { name: /Urutkan/ }));
    await user.click(await screen.findByRole('option', { name: 'Durasi terpanjang' }));
    expect(items().map((li) => li.textContent?.slice(0, 5))).toEqual(['Sejar', 'Langi', 'Promo']);
  });
});

describe('keadaan', () => {
  it('belum ada proyek → empty state dengan aksi ke Beranda', async () => {
    await setup([]);
    expect(await screen.findByText('Belum ada proyek')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Buat video' })).toHaveAttribute('href', '/');
  });
  it('gagal memuat → pesan alert', async () => {
    await setup([], { 'project:list': () => { throw ipcError('UNKNOWN', 'error.ai.unknown'); } });
    expect(await screen.findByText('Daftar proyek tidak bisa dimuat.')).toHaveAttribute('role', 'alert');
  });
  it('lolos axe', async () => {
    const { container } = await setup(Array.from({ length: 8 }, (_, i) => make(i + 1)));
    await screen.findByText('8 proyek');
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('menu kartu', () => {
  it('kartu = satu tombol yang membuka Studio (Enter); menu di luar tombol itu', async () => {
    const user = userEvent.setup();
    const { router } = await setup([make(1, { title: 'Langit Biru' })]);
    const card = screen.getByRole('button', { name: /^Langit Biru/ });
    card.focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('heading', { level: 1, name: 'Studio' });
    expect(router.state.location.pathname).toBe('/project/p1/studio');
  });

  it('Ganti nama: dialog, simpan lewat project:rename, daftar menyegarkan', async () => {
    const user = userEvent.setup();
    const { of } = await setup([make(1, { title: 'Lama' })]);
    await user.click(screen.getByRole('button', { name: 'Aksi proyek Lama' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Ganti nama' }));
    const field = await screen.findByLabelText('Judul proyek');
    await user.clear(field);
    await user.type(field, 'Baru{Enter}');
    await waitFor(() => expect(screen.getByRole('button', { name: /^Baru/ })).toBeInTheDocument());
    expect(of('project:rename')).toEqual([{ id: 'p1', title: 'Baru' }]);
  });

  it('Duplikat memanggil project:duplicate dan menampilkan salinannya', async () => {
    const user = userEvent.setup();
    await setup([make(1, { title: 'Asli' })]);
    await user.click(screen.getByRole('button', { name: 'Aksi proyek Asli' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Duplikat' }));
    expect(await screen.findByRole('button', { name: /^Asli \(salinan\)/ })).toBeInTheDocument();
  });
});

describe('hapus dengan undo (AC)', () => {
  const deleteFirst = async (user: ReturnType<typeof userEvent.setup>, title: string) => {
    await user.click(screen.getByRole('button', { name: `Aksi proyek ${title}` }));
    await user.click(await screen.findByRole('menuitem', { name: 'Hapus' }));
  };

  it('kartu hilang seketika, toast "dihapus" + Batalkan; Batalkan mengembalikan dan TIDAK menghapus sungguhan', async () => {
    const user = userEvent.setup();
    const { of } = await setup([make(1, { title: 'Langit' }), make(2, { title: 'Kopi' })]);
    await deleteFirst(user, 'Langit');
    expect(items()).toHaveLength(1);
    expect(await screen.findByText('Proyek “Langit” dihapus')).toBeInTheDocument();
    expect(of('project:delete')).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Batalkan' }));
    expect(items()).toHaveLength(2);
    expect(of('project:delete')).toEqual([]);
  });

  it('toast kedaluwarsa tanpa dibatalkan → project:delete dipanggil sekali dan daftar disegarkan', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const { of } = await setup([make(1, { title: 'Langit' }), make(2, { title: 'Kopi' })]);
      await deleteFirst(user, 'Langit');
      await act(async () => void vi.advanceTimersByTime(8100));
      await waitFor(() => expect(of('project:delete')).toEqual([{ id: 'p1' }]));
      await waitFor(() => expect(items()).toHaveLength(1));
    } finally {
      vi.useRealTimers();
    }
  });

  it('menutup toast (X) = menghapus sekarang; gagal menghapus → kartu kembali + toast galat', async () => {
    const user = userEvent.setup();
    await setup([make(1, { title: 'Langit' })], { 'project:delete': () => { throw ipcError('UNKNOWN', 'error.ai.unknown'); } });
    await deleteFirst(user, 'Langit');
    await user.click(await screen.findByRole('button', { name: 'Tutup notifikasi' }));
    expect(await screen.findByText('Proyek belum bisa dihapus.')).toBeInTheDocument();
    await waitFor(() => expect(items()).toHaveLength(1));
  });
});
