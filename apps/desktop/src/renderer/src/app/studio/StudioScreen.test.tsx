// @vitest-environment jsdom
import '../testSetup';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Settings } from '@gerak/ipc-contract';
import { createEmptyProject } from '@gerak/scene-spec';
import { axe } from '../../../../../../../packages/ui/src/test-utils';
import { createI18n } from '../../i18n';
import { installBridge, emitEvent } from '../onboarding/testBridge';
import { appRoutes } from '../routes';
import { DEFAULT_LAYOUT, studioLayoutStore } from './layoutStore';

const setWidth = (w: number) => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
  act(() => void window.dispatchEvent(new Event('resize')));
};

async function renderStudio(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  const doc = createEmptyProject({ title: 'Kerajaan Sriwijaya', aspect: '9:16', themeId: 'flat-2d', id: 'p1', seed: 1 });
  installBridge({ 'project:open': () => structuredClone(doc), 'project:save': () => ({ savedAt: 'x' }), 'settings:get': () => Settings.parse({}) });
  const i18n = await createI18n('id');
  const router = createMemoryRouter(appRoutes({ onboarding: false }), { initialEntries: ['/project/p1/studio'] });
  const utils = render(
    <I18nextProvider i18n={i18n}>
      <RouterProvider router={router} />
    </I18nextProvider>,
  );
  await screen.findByRole('heading', { level: 1, name: 'Kerajaan Sriwijaya' });
  return utils;
}

beforeEach(() => studioLayoutStore.set({ ...DEFAULT_LAYOUT }));
afterEach(() => setWidth(1280));

describe('Studio — tata letak responsif', () => {
  it('regular (1400): Chat AI · Pratinjau · Inspector · Timeline sebagai landmark bernama', async () => {
    await renderStudio(1400);
    expect(screen.getByRole('complementary', { name: 'Chat AI' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Inspector' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Pratinjau' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Timeline' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Daftar lapisan' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Chat AI' })).not.toBeInTheDocument(); // tab Chat hanya ada di mode compact
  });

  it('wide (≥ 1600): daftar lapisan permanen di samping Inspector', async () => {
    await renderStudio(1700);
    expect(screen.getByRole('region', { name: 'Daftar lapisan' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tampilkan lapisan' })).not.toBeInTheDocument();
  });

  it('AC: jendela 960 px → Chat dan Inspector menjadi tab di satu panel kanan', async () => {
    const user = userEvent.setup();
    await renderStudio(960);
    expect(screen.queryByRole('complementary', { name: 'Chat AI' })).not.toBeInTheDocument();
    const panel = screen.getByRole('complementary', { name: 'Panel samping' });
    const tabs = within(within(panel).getByRole('tablist', { name: 'Panel samping' })).getAllByRole('tab').map((t) => t.textContent);
    expect(tabs).toEqual(['Chat AI', 'Inspector', 'Lapisan']);
    expect(within(panel).getByRole('tab', { name: 'Chat AI' })).toHaveAttribute('aria-selected', 'true');
    await user.click(within(panel).getByRole('tab', { name: 'Inspector' }));
    expect(within(panel).getByRole('tablist', { name: 'Bagian Inspector' })).toBeInTheDocument(); // isi tab Inspector = Inspector bertab sendiri
  });

  it('mengikuti perubahan ukuran jendela tanpa muat ulang', async () => {
    await renderStudio(1400);
    expect(document.querySelector('[data-studio-mode]')).toHaveAttribute('data-studio-mode', 'regular');
    setWidth(1000);
    await waitFor(() => expect(document.querySelector('[data-studio-mode]')).toHaveAttribute('data-studio-mode', 'compact'));
    setWidth(1650);
    await waitFor(() => expect(document.querySelector('[data-studio-mode]')).toHaveAttribute('data-studio-mode', 'wide'));
  });

  it('laci Lapisan (regular): buka lewat tombol, Esc menutup', async () => {
    const user = userEvent.setup();
    await renderStudio(1400);
    const toggle = screen.getByRole('button', { name: 'Tampilkan lapisan' });
    await user.click(toggle);
    const inspector = screen.getByRole('complementary', { name: 'Inspector' });
    expect(within(inspector).getByRole('heading', { level: 2, name: 'Lapisan' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(within(inspector).queryByRole('heading', { level: 2, name: 'Lapisan' })).not.toBeInTheDocument();
  });
});

describe('Studio — pemisah dan ukuran yang diingat', () => {
  it('AC: pemisah dioperasikan keyboard, ukuran tersimpan dan dipakai lagi saat Studio dibuka ulang', async () => {
    const user = userEvent.setup();
    const first = await renderStudio(1400);
    const sep = screen.getByRole('separator', { name: 'Lebar panel Chat' });
    expect(sep).toHaveAttribute('aria-valuenow', String(DEFAULT_LAYOUT.chat));
    sep.focus();
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(sep).toHaveAttribute('aria-valuenow', String(DEFAULT_LAYOUT.chat + 4));
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(studioLayoutStore.getSnapshot().chat).toBe(DEFAULT_LAYOUT.chat + 14);
    first.unmount();

    await renderStudio(1400);
    expect(screen.getByRole('separator', { name: 'Lebar panel Chat' })).toHaveAttribute('aria-valuenow', String(DEFAULT_LAYOUT.chat + 14));
  });

  it('tinggi timeline dan lebar inspector juga dapat diubah dengan keyboard', async () => {
    const user = userEvent.setup();
    await renderStudio(1400);
    const timeline = screen.getByRole('separator', { name: 'Tinggi Timeline' });
    timeline.focus();
    await user.keyboard('{ArrowUp}');
    expect(studioLayoutStore.getSnapshot().top).toBe(DEFAULT_LAYOUT.top - 2);
    const inspector = screen.getByRole('separator', { name: 'Lebar Inspector' });
    inspector.focus();
    await user.keyboard('{ArrowLeft}');
    expect(studioLayoutStore.getSnapshot().inspector).toBeGreaterThan(DEFAULT_LAYOUT.inspector);
  });
});

describe('Studio — title bar dan pintasan', () => {
  it('judul proyek = h1, tautan kembali ke Pustaka, undo/redo nonaktif tanpa riwayat', async () => {
    await renderStudio(1400);
    expect(screen.getByRole('link', { name: /Pustaka/ })).toHaveAttribute('href', '/projects');
    expect(screen.getByRole('button', { name: 'Batalkan' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Ulangi' })).toBeDisabled();
  });

  it('⌘/Ctrl+\\ menyembunyikan panel samping dan tombolnya mengikuti (aria-pressed)', async () => {
    await renderStudio(1400);
    const toggle = screen.getByRole('button', { name: 'Sembunyikan panel samping' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.keyDown(window, { key: '\\', ctrlKey: true });
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Chat AI' })).not.toBeInTheDocument());
    expect(screen.queryByRole('complementary', { name: 'Inspector' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Pratinjau' })).toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(window, { key: '\\', metaKey: true });
    await waitFor(() => expect(screen.getByRole('complementary', { name: 'Chat AI' })).toBeInTheDocument());
  });

  it('tidak menampilkan dekorasi lobi (bintang, ombak, tile, maskot dekoratif) di Studio', async () => {
    const { container } = await renderStudio(1400);
    expect(container.querySelector('[data-gk-lobby-backdrop]')).toBeNull();
    expect(container.querySelector('[data-gk-mascot]')).toBeNull();
    expect(container.querySelector('[data-gk-tile]')).toBeNull();
  });

  it.each([1400, 960, 1700])('lolos axe (struktur/ARIA) pada lebar %i', async (width) => {
    const { container } = await renderStudio(width);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('Studio — status generasi animasi dari Storyboard', () => {
  it('menampilkan progres pembuatan animasi saat membawa state.jobId, bisa membatalkan, dan memuat ulang adegan saat selesai', async () => {
    const user = userEvent.setup();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1400 });
    const base = createEmptyProject({ title: 'Robot Cerdas', aspect: '9:16', themeId: 'flat-2d', id: 'p1', seed: 1 });
    let withScenes = structuredClone(base);
    const bridge = installBridge({
      'project:open': () => structuredClone(withScenes),
      'project:save': () => ({ savedAt: 'x' }),
      'settings:get': () => Settings.parse({}),
      'ai:cancel': () => ({ cancelled: true }),
    });
    const i18n = await createI18n('id');
    const router = createMemoryRouter(appRoutes({ onboarding: false }), {
      initialEntries: [{ pathname: '/project/p1/studio', state: { jobId: 'job-anim-1' } }],
    });
    render(
      <I18nextProvider i18n={i18n}>
        <RouterProvider router={router} />
      </I18nextProvider>,
    );
    await screen.findByRole('heading', { level: 1, name: 'Robot Cerdas' });

    // Tidak menampilkan pesan kosong yang membingungkan saat AI sedang berjalan.
    expect(screen.getByText('Sedang membuat animasi adegan…')).toBeInTheDocument();
    expect(screen.getByText('Menyiapkan adegan untuk timeline…')).toBeInTheDocument();
    expect(screen.queryByText('Belum ada adegan untuk dipratinjau.')).not.toBeInTheDocument();

    act(() => {
      emitEvent('job:progress', { jobId: 'job-anim-1', stage: 'animate', pct: 43, message: '3/7' });
    });
    expect(await screen.findByText(/3\/7 · 43%/)).toBeInTheDocument();

    const preview = screen.getByRole('region', { name: 'Pratinjau' });
    await user.click(within(preview).getByRole('button', { name: 'Batalkan' }));
    expect(bridge.of('ai:cancel')).toEqual([{ jobId: 'job-anim-1' }]);

    // Saat adegan selesai ditulis main dan job:done datang, Studio otomatis memuat ulang proyek.
    withScenes = {
      ...structuredClone(base),
      scenes: [
        {
          id: 'sc1',
          storyboardId: 'sb1',
          name: 'Adegan Pembuka',
          recipe: 'hero-landscape-title',
          durationInFrames: 90,
          durationLocked: false,
          background: { kind: 'solid', color: '$bg' },
          ambient: [],
          elements: [],
        },
      ],
    };
    act(() => {
      emitEvent('job:done', { jobId: 'job-anim-1', result: { kind: 'scenes', ready: 1, error: 0, cancelled: 0, total: 1 } });
    });
    await waitFor(() => expect(screen.queryByText('Sedang membuat animasi adegan…')).not.toBeInTheDocument());
    expect(screen.getByText('Adegan Pembuka')).toBeInTheDocument();
  });
});
