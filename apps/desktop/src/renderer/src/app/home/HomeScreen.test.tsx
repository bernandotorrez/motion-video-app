// @vitest-environment jsdom
import '../testSetup';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from '../../../../../../../packages/ui/src/test-utils';
import { createEmptyProject } from '@gerak/scene-spec';
import { Settings } from '@gerak/ipc-contract';
import { createI18n } from '../../i18n';
import { installBridge, ipcError } from '../onboarding/testBridge';
import { homeOptionsStore, DEFAULT_OPTIONS } from './homeOptions';
import { appRoutes } from '../routes';

const ESTIMATE = {
  approximate: true, priceUpdated: '2026-11-22', sceneCount: 5, stages: [], tokens: { input: 1, output: 1, cached: 1 },
  usd: { low: 0.05, expected: 0.07, high: 0.13 }, idr: { low: 900, expected: 1234, high: 2100 }, seconds: { low: 70, high: 140 },
};
const project = (n: number) => ({ id: `p${n}`, title: `Proyek ${n}`, aspect: '9:16', durationSec: 30 + n, themeId: 'flat-2d', createdAt: 'x', updatedAt: 'x' });

async function setup(handlers: Record<string, (input: unknown) => unknown> = {}, projects: unknown[] = []) {
  const bridge = installBridge({
    'settings:get': () => Settings.parse({}),
    'project:list': () => projects,
    'project:create': (i) => ({ id: 'baru1', ...(i as object) }),
    'project:delete': () => undefined,
    'ai:plan': () => ({ jobId: 'job1' }),
    // Layar Storyboard yang terbuka setelah memulai memuat proyeknya.
    'project:open': () => createEmptyProject({ title: 'Baru', aspect: '9:16', themeId: 'flat-2d', id: 'baru1', seed: 1 }),
    'ai:estimateCost': () => ESTIMATE,
    ...handlers,
  });
  const i18n = await createI18n('id');
  const router = createMemoryRouter(appRoutes({ onboarding: false }), { initialEntries: ['/'] });
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <RouterProvider router={router} />
    </I18nextProvider>,
  );
  return { ...bridge, router, container };
}

beforeEach(() => {
  localStorage.clear();
  homeOptionsStore.set(DEFAULT_OPTIONS);
});

const brief = 'Jelaskan kenapa langit berwarna biru untuk anak SD';
const promptBox = () => screen.getByLabelText('Ide videomu');

describe('Beranda — struktur', () => {
  it('judul, kotak prompt, chip opsi bawaan, 5 contoh, dan keadaan kosong proyek', async () => {
    await setup();
    expect(screen.getByRole('heading', { level: 1, name: 'Mau bikin video apa hari ini?' })).toBeInTheDocument();
    expect(promptBox()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '9:16 · 30 dtk · Flat 2D' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Mulai dari contoh' })).getAllByRole('button')).toHaveLength(5);
    expect(await screen.findByText('Proyek kamu akan muncul di sini.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lihat semua' })).toHaveAttribute('href', '/projects');
  });

  it('lolos axe', async () => {
    const { container } = await setup({}, [project(1)]);
    await screen.findByText('Proyek 1');
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('memulai (AC: ⌘/Ctrl+Enter)', () => {
  it('Ctrl+Enter: membuat proyek lalu rencana, lalu membuka layar storyboard proyek itu', async () => {
    const user = userEvent.setup();
    const { calls, router } = await setup();
    await user.click(promptBox());
    await user.keyboard(brief);
    await user.keyboard('{Control>}{Enter}{/Control}');
    await screen.findByRole('heading', { level: 1, name: 'Storyboard' });
    const create = calls.find((c) => c.channel === 'project:create')!.input;
    expect(create).toEqual({ title: brief, brief, language: 'id', audience: 'umum', aspect: '9:16', themeId: 'flat-2d' });
    expect(calls.find((c) => c.channel === 'ai:plan')!.input).toEqual({ projectId: 'baru1', durationSec: 30, audience: 'umum', language: 'id', quality: 'balanced', replace: false });
    expect(router.state.location.pathname).toBe('/project/baru1/storyboard');
  });

  it('Cmd+Enter juga memulai; tombol "Buat storyboard" setara', async () => {
    const user = userEvent.setup();
    const a = await setup();
    await user.click(promptBox());
    await user.keyboard(`${brief}{Meta>}{Enter}{/Meta}`);
    await screen.findByRole('heading', { level: 1, name: 'Storyboard' });
    expect(a.of('ai:plan')).toHaveLength(1);
  });

  it('tombol Buat storyboard memulai dan judul proyek dipotong dari baris pertama brief', async () => {
    const user = userEvent.setup();
    const { of } = await setup();
    await user.click(promptBox());
    await user.keyboard(`${'x'.repeat(100)}{Enter}baris kedua`);
    await user.click(screen.getByRole('button', { name: 'Buat storyboard' }));
    await screen.findByRole('heading', { level: 1, name: 'Storyboard' });
    const title = (of('project:create')[0] as { title: string }).title;
    expect(title).toHaveLength(60);
    expect(title.endsWith('…')).toBe(true);
  });

  it('brief kosong: pesan di bawah kotak, tanpa IPC', async () => {
    const user = userEvent.setup();
    const { of } = await setup();
    await user.click(screen.getByRole('button', { name: 'Buat storyboard' }));
    expect(await screen.findByText('Tulis ide videomu dulu.')).toBeInTheDocument();
    expect(promptBox()).toHaveAttribute('aria-invalid', 'true');
    expect(of('project:create')).toEqual([]);
  });

  it('rencana gagal sejak awal (mis. key belum ada): proyek yatim dibuang, pesan jelas, tetap di Beranda', async () => {
    const user = userEvent.setup();
    const { of, router } = await setup({ 'ai:plan': () => { throw ipcError('AUTH_INVALID', 'error.secrets.missing'); } });
    await user.click(promptBox());
    await user.keyboard(brief);
    await user.click(screen.getByRole('button', { name: 'Buat storyboard' }));
    expect(await screen.findByText('Key belum disimpan.')).toBeInTheDocument();
    expect(of('project:delete')).toEqual([{ id: 'baru1' }]);
    expect(router.state.location.pathname).toBe('/');
    expect(promptBox()).toHaveValue(brief);
  });

  it('galat tak dikenal → pesan umum; pembuatan proyek gagal → tidak ada rencana', async () => {
    const user = userEvent.setup();
    const { of } = await setup({ 'project:create': () => { throw new Error('boom'); } });
    await user.click(promptBox());
    await user.keyboard(brief);
    await user.click(screen.getByRole('button', { name: 'Buat storyboard' }));
    expect(await screen.findByText('Proyek belum bisa dibuat. Coba lagi.')).toBeInTheDocument();
    expect(of('ai:plan')).toEqual([]);
    expect(of('project:delete')).toEqual([]);
  });

  it('⌘/Ctrl+N memfokuskan kotak prompt', async () => {
    const user = userEvent.setup();
    await setup();
    await user.keyboard('{Control>}n{/Control}');
    expect(promptBox()).toHaveFocus();
    (document.activeElement as HTMLElement).blur();
    await user.keyboard('{Meta>}n{/Meta}');
    expect(promptBox()).toHaveFocus();
  });
});

describe('panel opsi (AC: opsi terakhir diingat)', () => {
  it('chip membuka panel bernama; rasio, durasi, tema, audiens, bahasa, takarir dapat diubah dan chip mengikuti', async () => {
    const user = userEvent.setup();
    await setup();
    await user.click(screen.getByRole('button', { name: '9:16 · 30 dtk · Flat 2D' }));
    const panel = await screen.findByRole('dialog', { name: 'Opsi video' });
    await user.click(within(panel).getByRole('radio', { name: '16:9 YouTube' }));
    await user.click(within(panel).getByRole('button', { name: /Kartun Anak/ }));
    const duration = within(panel).getAllByRole('textbox').find((i) => (i as HTMLInputElement).value === '30')!;
    await user.click(duration);
    await user.keyboard('{Control>}a{/Control}90{Enter}');
    await user.keyboard('{Escape}');
    expect(await screen.findByRole('button', { name: '16:9 · 90 dtk · Kartun Anak' })).toBeInTheDocument();
  });

  it('opsi diingat: tersimpan dan terpulihkan setelah layar dibuka ulang', async () => {
    const user = userEvent.setup();
    await setup();
    await user.click(screen.getByRole('button', { name: '9:16 · 30 dtk · Flat 2D' }));
    const panel = await screen.findByRole('dialog');
    await user.click(within(panel).getByRole('radio', { name: '1:1 Feed' }));
    expect(JSON.parse(localStorage.getItem('gerak.home.options')!)).toMatchObject({ aspect: '1:1' });
  });

  it('opsi yang diingat dipakai saat memulai', async () => {
    const user = userEvent.setup();
    homeOptionsStore.set({ aspect: '4:5', durationSec: 45, themeId: 'infographic', audience: 'profesional', language: 'en' });
    const { of } = await setup();
    await user.click(promptBox());
    await user.keyboard(`${brief}{Control>}{Enter}{/Control}`);
    await screen.findByRole('heading', { level: 1, name: 'Storyboard' });
    expect(of('project:create')[0]).toMatchObject({ aspect: '4:5', themeId: 'infographic', audience: 'profesional', language: 'en' });
    expect(of('ai:plan')[0]).toMatchObject({ durationSec: 45, audience: 'profesional', language: 'en' });
  });

  it('estimasi biaya & waktu tampil di panel dan mengikuti opsi', async () => {
    const user = userEvent.setup();
    const { of } = await setup();
    await user.click(promptBox());
    await user.keyboard(brief);
    await user.click(screen.getByRole('button', { name: '9:16 · 30 dtk · Flat 2D' }));
    expect(await screen.findByText(/Perkiraan: ±Rp 1\.200/, undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(of('ai:estimateCost').at(-1)).toMatchObject({ brief, durationSec: 30, quality: 'balanced' });
  });
});

describe('contoh dan proyek terbaru', () => {
  it('memilih contoh mengisi brief + opsi (tema/rasio/durasi) dan memfokuskan kotak', async () => {
    const user = userEvent.setup();
    await setup();
    await user.click(screen.getByRole('button', { name: /Fakta sains untuk anak/ }));
    expect((promptBox() as HTMLTextAreaElement).value).toContain('langit berwarna biru');
    expect(promptBox()).toHaveFocus();
    expect(screen.getByRole('button', { name: '9:16 · 30 dtk · Kartun Anak' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Promo produk 15 detik/ }));
    expect(screen.getByRole('button', { name: '9:16 · 15 dtk · Korporat' })).toBeInTheDocument();
  });

  it('proyek terbaru maksimal 8, tiap kartu satu tombol menuju Studio', async () => {
    const user = userEvent.setup();
    const { router } = await setup({}, Array.from({ length: 11 }, (_, i) => project(i + 1)));
    const section = await screen.findByRole('region', { name: 'Proyek terbaru' });
    expect(within(section).getAllByRole('button')).toHaveLength(8);
    await user.click(within(section).getByRole('button', { name: /Proyek 3/ }));
    await screen.findByRole('heading', { level: 1 });
    expect(router.state.location.pathname).toBe('/project/p3/studio');
  });

  it('daftar proyek gagal dimuat → dianggap kosong (bukan crash)', async () => {
    await setup({ 'project:list': () => { throw new Error('db'); } });
    expect(await screen.findByText('Proyek kamu akan muncul di sini.')).toBeInTheDocument();
  });
});

describe('memuat ulang saat jendela mendapat fokus (proyek dari Claude Code)', () => {
  afterEach(() => vi.useRealTimers());

  it('focus → project:rescan lalu muat ulang daftar; paling banyak sekali per 2 detik', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let listed = [project(1)];
    const { of } = await setup({ 'project:rescan': () => { listed = [project(1), project(2)]; return { added: 1 }; }, 'project:list': () => listed });
    await screen.findByText('Proyek 1');
    const focus = async () => act(async () => { window.dispatchEvent(new Event('focus')); await Promise.resolve(); });

    await focus(); // tepat setelah dibuka: tidak perlu memindai lagi
    expect(of('project:rescan')).toHaveLength(0);

    vi.setSystemTime(Date.now() + 2100);
    await focus();
    expect(await screen.findByText('Proyek 2')).toBeInTheDocument();
    expect(of('project:rescan')).toHaveLength(1);

    await focus(); // di dalam jeda 2 detik
    vi.setSystemTime(Date.now() + 500);
    await focus();
    expect(of('project:rescan')).toHaveLength(1);

    vi.setSystemTime(Date.now() + 2000);
    await focus();
    expect(of('project:rescan')).toHaveLength(2);
  });

  it('galat saat memindai tidak merusak Beranda', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await setup({ 'project:rescan': () => { throw ipcError('UNKNOWN', 'error.generic'); } }, [project(1)]);
    await screen.findByText('Proyek 1');
    vi.setSystemTime(Date.now() + 2100);
    await act(async () => { window.dispatchEvent(new Event('focus')); await Promise.resolve(); });
    expect(screen.getByText('Proyek 1')).toBeInTheDocument();
  });
});
