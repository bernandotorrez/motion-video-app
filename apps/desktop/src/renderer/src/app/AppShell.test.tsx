// @vitest-environment jsdom
import './testSetup';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { RouterProvider } from 'react-router/dom';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '../i18n';
import { AppShell } from './AppShell';
import { NAV_ITEMS } from './navItems';
import { appRoutes, createTestRouter } from './routes';
import { createMemoryRouter } from 'react-router';
import { createUiStore } from './uiStore';
import { Settings } from '@gerak/ipc-contract';
import { installBridge } from './onboarding/testBridge';

const i18n = await createI18n('id');

function renderApp(initial = '/') {
  installBridge({ 'project:list': () => [], 'settings:get': () => Settings.parse({}), 'secrets:has': () => false, 'secrets:status': () => ({ backend: 'keychain' }), 'ai:estimateCost': () => { throw new Error('tidak dipakai'); } });
  const router = createTestRouter([initial]);
  const utils = render(
    <I18nextProvider i18n={i18n}>
      <RouterProvider router={router} />
    </I18nextProvider>,
  );
  return { router, ...utils };
}

// Axe di sini hanya struktur/ARIA (jsdom tanpa layout); kontras diperiksa di browser nyata (E2E shell.spec.ts).
import { axe } from '../../../../../../packages/ui/src/test-utils';

describe('AppShell — landmark dan struktur', () => {
  it('tepat satu banner, navigasi bernama, main, dan live region status', () => {
    renderApp();
    expect(screen.getAllByRole('banner')).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: 'Navigasi utama' })).toBeInTheDocument();
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
  });

  it('rail memuat semua layar dari NAV_ITEMS sebagai link bernama', () => {
    renderApp();
    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' });
    expect(within(nav).getAllByRole('link').map((l) => l.textContent)).toEqual(['Beranda', 'Proyek', 'Tema', 'Brand Kit', 'Akademi', 'Paket', 'Pengaturan']);
    expect(NAV_ITEMS).toHaveLength(7);
  });

  it('setiap layar punya tepat satu h1 = judul layar', async () => {
    const user = userEvent.setup();
    renderApp();
    for (const name of ['Beranda', 'Proyek', 'Tema', 'Brand Kit', 'Akademi', 'Paket', 'Pengaturan']) {
      await user.click(screen.getByRole('link', { name }));
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      // Beranda punya judul sendiri (sapaan); layar lain memakai nama rail.
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(name === 'Beranda' ? 'Mau bikin video apa hari ini?' : name);
    }
  });

  it('lolos axe (struktur/ARIA)', async () => {
    const { container } = renderApp();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('AppShell — navigasi keyboard penuh', () => {
  it('urutan Tab: skip link → semua link rail → tombol ciutkan → konten utama', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Lewati ke konten utama' })).toHaveFocus();
    for (const name of ['Beranda', 'Proyek', 'Tema', 'Brand Kit', 'Akademi', 'Paket', 'Pengaturan']) {
      await user.tab();
      expect(screen.getByRole('link', { name })).toHaveFocus();
    }
    await user.tab();
    expect(screen.getByRole('button', { name: 'Ciutkan navigasi' })).toHaveFocus();
  });

  it('Enter pada link rail berpindah layar; aria-current="page" hanya pada layar aktif', async () => {
    const user = userEvent.setup();
    renderApp();
    expect(screen.getByRole('link', { name: 'Beranda' })).toHaveAttribute('aria-current', 'page');
    await user.tab();
    await user.tab();
    await user.tab(); // Proyek
    expect(screen.getByRole('link', { name: 'Proyek' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Proyek');
    const current = screen.getAllByRole('link').filter((l) => l.getAttribute('aria-current') === 'page');
    expect(current.map((l) => l.textContent)).toEqual(['Proyek']);
  });

  it('beranda ("/") tidak ikut aktif di layar lain (end)', async () => {
    renderApp('/themes');
    expect(screen.getByRole('link', { name: 'Beranda' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Tema' })).toHaveAttribute('aria-current', 'page');
  });
});

describe('AppShell — judul jendela, fokus, pengumuman', () => {
  it('judul jendela = "Layar · Gerak Studio" dan mengikuti layar', async () => {
    const user = userEvent.setup();
    renderApp();
    expect(document.title).toBe('Beranda · Gerak Studio');
    await user.click(screen.getByRole('link', { name: 'Pengaturan' }));
    expect(document.title).toBe('Pengaturan · Gerak Studio');
  });

  it('muatan pertama TIDAK mencuri fokus; berpindah layar memindahkan fokus ke h1 dan mengumumkannya', async () => {
    const user = userEvent.setup();
    renderApp();
    expect(document.body).toHaveFocus();
    await user.click(screen.getByRole('link', { name: 'Tema' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Tema' })).toHaveFocus();
    expect(screen.getAllByRole('status').map((s) => s.textContent)).toContain('Membuka Tema');
  });

  it('judul/pengumuman mengikuti bahasa UI (en)', async () => {
    const en = await createI18n('en');
    const router = createTestRouter(['/']);
    const user = userEvent.setup();
    render(
      <I18nextProvider i18n={en}>
        <RouterProvider router={router} />
      </I18nextProvider>,
    );
    await user.click(screen.getByRole('link', { name: 'Projects' }));
    expect(document.title).toBe('Projects · Gerak Studio');
    expect(screen.getAllByRole('status').map((s) => s.textContent)).toContain('Opened Projects');
  });
});

describe('AppShell — skip link', () => {
  it('Enter memindahkan fokus ke main TANPA mengubah rute (hash router)', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/projects');
    await user.tab();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('main')).toHaveFocus();
    expect(router.state.location.pathname).toBe('/projects');
  });

  it('tersembunyi secara visual saat tidak difokus (sr-only) tetapi ada di pohon aksesibilitas', () => {
    renderApp();
    const link = screen.getByRole('link', { name: 'Lewati ke konten utama' });
    expect(link.className).toContain('sr-only');
    expect(link.className).toContain('focus:not-sr-only');
  });
});

describe('AppShell — rute tak dikenal dan galat', () => {
  it('alamat tak dikenal → layar "Halaman tidak ditemukan" dengan jalan pulang; judul jendela mengikuti', async () => {
    const user = userEvent.setup();
    renderApp('/tidak-ada');
    expect(screen.getByRole('heading', { name: 'Halaman tidak ditemukan' })).toBeInTheDocument();
    expect(document.title).toBe('Halaman tidak ditemukan · Gerak Studio');
    await user.click(screen.getByRole('link', { name: 'Kembali ke Beranda' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mau bikin video apa hari ini?');
  });

  it('layar yang melempar galat → batas galat per layar (alert + Muat ulang), kerangka tetap utuh', () => {
    const Boom = () => {
      throw new Error('meledak');
    };
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const routes = appRoutes({ onboarding: false });
    routes[0]!.children!.push({ path: 'rusak', element: <Boom />, handle: { titleKey: 'nav.home' } });
    const router = createMemoryRouter(routes, { initialEntries: ['/rusak'] });
    render(
      <I18nextProvider i18n={i18n}>
        <RouterProvider router={router} />
      </I18nextProvider>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Layar ini mengalami masalah');
    expect(screen.getByRole('button', { name: 'Muat ulang' })).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});

describe('Rail ciut (uiStore)', () => {
  it('tombol ciutkan bernama berganti label; label link tetap ada untuk pembaca layar', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole('button', { name: 'Ciutkan navigasi' }));
    expect(screen.getByRole('button', { name: 'Bentangkan navigasi' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Proyek' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bentangkan navigasi' }));
  });

  it('AppShell diekspor dan dapat dipakai sebagai elemen rute', () => {
    expect(typeof AppShell).toBe('function');
  });
});

describe('createUiStore', () => {
  it('menyimpan dan memuat ulang; berlangganan; tidak memberi tahu bila nilai sama', () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    const a = createUiStore(storage);
    const seen = vi.fn();
    a.subscribe(seen);
    a.set({ railCollapsed: true });
    a.set({ railCollapsed: true });
    expect(seen).toHaveBeenCalledTimes(1);
    expect(createUiStore(storage).getSnapshot().railCollapsed).toBe(true);
  });

  it('penyimpanan rusak/tak tersedia → bawaan, tanpa melempar', () => {
    const broken = { getItem: () => '{rusak', setItem: () => { throw new Error('penuh'); } };
    const s = createUiStore(broken);
    expect(s.getSnapshot().railCollapsed).toBe(false);
    expect(() => s.set({ railCollapsed: true })).not.toThrow();
    expect(s.getSnapshot().railCollapsed).toBe(true);
    expect(createUiStore(undefined).getSnapshot().railCollapsed).toBe(false);
  });
});
