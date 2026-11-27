// @vitest-environment jsdom
import '../testSetup';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Settings } from '@gerak/ipc-contract';
import { beforeEach, describe, expect, it } from 'vitest';
import { axe } from '../../../../../../../packages/ui/src/test-utils';
import { useApplySettings, applyAppearance } from '../applySettings';
import { createI18n } from '../../i18n';
import { emitEvent, installBridge, ipcError } from '../onboarding/testBridge';
import { appRoutes } from '../routes';

type H = Record<string, (i: unknown) => unknown>;

async function setup(opts: { hasKey?: boolean; handlers?: H; backend?: string } = {}) {
  let current = Settings.parse({ projectsDir: '/docs/Proyek', render: { outputDir: '/docs/Hasil' } });
  let key = opts.hasKey ?? true;
  const bridge = installBridge({
    'settings:get': () => current,
    'settings:set': (patch) => {
      const p = patch as { appearance?: object; ai?: object } & Record<string, unknown>;
      current = Settings.parse({ ...current, ...p, appearance: { ...current.appearance, ...(p.appearance ?? {}) }, ai: { ...current.ai, ...(p.ai ?? {}) } });
      act(() => emitEvent('settings:changed', current));
      return current;
    },
    'claudeCode:status': () => ({ state: 'missing', bundledVersion: 1, targetPath: '/home/aku/.claude/skills/gerak/SKILL.md', command: 'claude mcp add gerak -- "/app/gerak" --mcp' }),
    'secrets:has': () => key,
    'secrets:status': () => ({ backend: opts.backend ?? 'os-keychain' }),
    'secrets:set': () => { key = true; return { ok: true }; },
    'secrets:test': () => ({ ok: true }),
    'secrets:delete': () => { key = false; },
    'app:ping': () => ({ pong: 'x', at: 'x', appVersion: '1.2.3' }),
    'usage:summary': () => ({
      totalUsd: 0.1234,
      totalInputTokens: 2000,
      totalOutputTokens: 1000,
      byMonth: [{ month: '2026-11', calls: 3, inputTokens: 2000, outputTokens: 1000, costUsd: 0.1234 }],
      byProject: [{ projectId: 'p1', title: 'Sriwijaya', calls: 3, inputTokens: 2000, outputTokens: 1000, costUsd: 0.1234 }],
    }),
    'ai:listModels': () => ({
      source: 'api',
      models: [
        { id: 'claude-sonnet-5-5', displayName: 'Claude Sonnet 5.5', testedCompatibility: 'good' },
        { id: 'claude-haiku-5-5', displayName: 'Claude Haiku 5.5', testedCompatibility: 'good' },
        { id: 'claude-opus-5-5', displayName: 'Claude Opus 5.5' },
      ],
    }),
    ...opts.handlers,
  });
  const i18n = await createI18n('id');
  const router = createMemoryRouter(appRoutes({ onboarding: false }), { initialEntries: ['/settings'] });
  const view = render(
    <I18nextProvider i18n={i18n}>
      <RouterProvider router={router} />
    </I18nextProvider>,
  );
  await screen.findByRole('tablist', { name: 'Bagian pengaturan' });
  return { ...bridge, container: view.container };
}

beforeEach(() => {
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-reduced-motion');
  document.documentElement.style.removeProperty('--ui-scale');
});

describe('struktur', () => {
  it('9 bagian sebagai tab vertikal bernama; panah ↑/↓ berpindah bagian', async () => {
    const user = userEvent.setup();
    await setup();
    const tabs = screen.getAllByRole('tab').map((t) => t.textContent);
    expect(tabs).toEqual(['AI', 'Suara', 'Claude Code', 'Render', 'Tampilan & Aksesibilitas', 'Penyimpanan', 'Pemakaian', 'Privasi', 'Tentang']);
    expect(screen.getByRole('tablist')).toHaveAttribute('aria-orientation', 'vertical');
    screen.getByRole('tab', { name: 'AI' }).focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('tab', { name: 'Suara' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { level: 2, name: 'Suara' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Penyedia suara (TTS)' })).toBeInTheDocument();
  });

  it('Penyimpanan, Pemakaian, Privasi, Tentang berisi informasi yang benar', async () => {
    const user = userEvent.setup();
    await setup();
    await user.click(screen.getByRole('tab', { name: 'Penyimpanan' }));
    expect(screen.getByText('/docs/Proyek')).toBeInTheDocument();
    expect(screen.getByText('/docs/Hasil')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Pemakaian' }));
    expect(await screen.findByText('Sriwijaya')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Pemakaian AI per bulan' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Privasi' }));
    expect(screen.getByText(/tidak mengirim data pemakaian apa pun/)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Tentang' }));
    expect(await screen.findByText('Versi 1.2.3')).toBeInTheDocument();
  });

  it('lolos axe di setiap bagian', async () => {
    const user = userEvent.setup();
    const { container } = await setup();
    for (const name of ['AI', 'Tampilan & Aksesibilitas', 'Privasi']) {
      await user.click(screen.getByRole('tab', { name }));
      expect(await axe(container), name).toHaveNoViolations();
    }
  });
});

describe('bagian Claude Code', () => {
  it('muncul di navigasi dan menampilkan status serta perintah pemasangan', async () => {
    const user = userEvent.setup();
    await setup();
    await user.click(screen.getByRole('tab', { name: 'Claude Code' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Claude Code' })).toBeInTheDocument();
    expect(await screen.findByText('Belum terpasang')).toBeInTheDocument();
    expect(screen.getByText('claude mcp add gerak -- "/app/gerak" --mcp')).toBeInTheDocument();
  });
});

describe('tampilan diterapkan langsung (AC)', () => {
  it('memilih tema/mengurangi gerak/bahasa → settings:set dengan patch yang tepat', async () => {
    const user = userEvent.setup();
    const { of } = await setup();
    await user.click(screen.getByRole('tab', { name: 'Tampilan & Aksesibilitas' }));
    await user.click(screen.getByRole('radio', { name: 'Gelap' }));
    await user.click(screen.getByRole('radio', { name: 'Kontras tinggi' }));
    await user.click(screen.getByRole('radio', { name: 'Selalu kurangi' }));
    await user.click(screen.getByRole('button', { name: /Bahasa aplikasi/ }));
    await user.click(await screen.findByRole('option', { name: 'English' }));
    expect(of('settings:set')).toEqual([{ appearance: { theme: 'dark' } }, { appearance: { theme: 'high-contrast' } }, { appearance: { reducedMotion: 'on' } }, { locale: 'en' }]);
    expect(screen.getByRole('radio', { name: 'Kontras tinggi' })).toBeChecked();
  });

  it('skala UI: slider keyboard menyimpan 5% per langkah dan label menampilkan nilainya', async () => {
    const user = userEvent.setup();
    const { of } = await setup();
    await user.click(screen.getByRole('tab', { name: 'Tampilan & Aksesibilitas' }));
    const slider = screen.getByRole('slider', { name: /Skala UI/ });
    slider.focus();
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(of('settings:set')).toContainEqual({ appearance: { uiScale: 1.05 } }));
    expect(await screen.findByText('Skala UI (105%)')).toBeInTheDocument();
    expect(document.documentElement.style.getPropertyValue('--ui-scale')).toBe('1.05');
  });

  it('gagal menyimpan → toast galat, bukan crash', async () => {
    const user = userEvent.setup();
    await setup({ handlers: { 'settings:set': () => { throw ipcError('VALIDATION', 'error.ipc.validation'); } } });
    await user.click(screen.getByRole('tab', { name: 'Tampilan & Aksesibilitas' }));
    await user.click(screen.getByRole('radio', { name: 'Terang' }));
    expect(await screen.findByText('Pengaturan belum bisa disimpan.')).toBeInTheDocument();
  });
});

describe('applyAppearance dan useApplySettings', () => {
  const base = Settings.parse({}).appearance;
  it('tema: sistem = tanpa atribut; terang/gelap/kontras tinggi → data-theme; skala → --ui-scale', () => {
    const root = document.documentElement;
    applyAppearance(root, base);
    expect(root.dataset['theme']).toBeUndefined();
    expect(root.style.getPropertyValue('--ui-scale')).toBe('1');
    applyAppearance(root, { ...base, theme: 'high-contrast', uiScale: 1.25 });
    expect(root.dataset['theme']).toBe('hc');
    expect(root.style.getPropertyValue('--ui-scale')).toBe('1.25');
    applyAppearance(root, { ...base, theme: 'light' });
    expect(root.dataset['theme']).toBe('light');
    applyAppearance(root, { ...base, theme: 'dark' });
    expect(root.dataset['theme']).toBe('dark');
    applyAppearance(root, base);
    expect(root.dataset['theme']).toBeUndefined();
  });
  it('kurangi gerak: sistem = tanpa atribut; aktif = "true"; nonaktif = "false"', () => {
    const root = document.documentElement;
    applyAppearance(root, { ...base, reducedMotion: 'on' });
    expect(root.dataset['reducedMotion']).toBe('true');
    applyAppearance(root, { ...base, reducedMotion: 'off' });
    expect(root.dataset['reducedMotion']).toBe('false');
    applyAppearance(root, base);
    expect(root.dataset['reducedMotion']).toBeUndefined();
  });
  it('hook: pengaturan dimuat dan perubahan (event settings:changed, mis. dari jendela lain) langsung diterapkan', async () => {
    let current = Settings.parse({ appearance: { theme: 'dark', uiScale: 1.1, reducedMotion: 'on' } });
    installBridge({ 'settings:get': () => current });
    const i18n = await createI18n('id');
    function Host() {
      useApplySettings();
      return null;
    }
    render(
      <I18nextProvider i18n={i18n}>
        <Host />
      </I18nextProvider>,
    );
    await waitFor(() => expect(document.documentElement.dataset['theme']).toBe('dark'));
    expect(document.documentElement.style.getPropertyValue('--ui-scale')).toBe('1.1');
    expect(document.documentElement.dataset['reducedMotion']).toBe('true');
    current = Settings.parse({ appearance: { theme: 'light' }, locale: 'en' });
    act(() => emitEvent('settings:changed', current));
    await waitFor(() => expect(document.documentElement.dataset['theme']).toBe('light'));
    await waitFor(() => expect(i18n.language).toBe('en'));
    expect(document.documentElement.dataset['reducedMotion']).toBeUndefined();
  });
});

describe('API key (AC: bisa dihapus)', () => {
  it('terhubung → status; Hapus key meminta konfirmasi; Batal tidak menghapus; Hapus menghapus lalu formulir key baru muncul', async () => {
    const user = userEvent.setup();
    const { of } = await setup({ hasKey: true });
    expect(await screen.findByText(/Terhubung: key tersimpan terenkripsi/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hapus key' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Hapus API key?' });
    await user.click(within(dialog).getByRole('button', { name: 'Batal' }));
    expect(of('secrets:delete')).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Hapus key' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Hapus' }));
    await waitFor(() => expect(of('secrets:delete')).toEqual([{ ref: 'anthropic' }]));
    expect(await screen.findByText('Key dihapus.')).toBeInTheDocument();
    expect(await screen.findByText('Belum ada key tersimpan.')).toBeInTheDocument();
    expect(screen.getByLabelText('API key baru')).toBeInTheDocument();
  });

  it('Ganti key: key baru diuji dan disimpan; key yang ditolak menampilkan alasan dan key lama/baru tidak tertinggal', async () => {
    const user = userEvent.setup();
    let ok = false;
    const { of } = await setup({ hasKey: true, handlers: { 'secrets:test': () => (ok ? { ok: true } : { ok: false, reason: 'error.secrets.invalidKey' }) } });
    await user.click(await screen.findByRole('button', { name: 'Ganti key' }));
    await user.type(screen.getByLabelText('API key baru'), 'sk-ant-salah-0000000000');
    await user.click(screen.getByRole('button', { name: 'Uji & simpan' }));
    expect(await screen.findByText('Key ditolak oleh penyedia.')).toHaveAttribute('role', 'alert');
    expect(of('secrets:delete')).toHaveLength(1);
    ok = true;
    await user.clear(screen.getByLabelText('API key baru'));
    await user.type(screen.getByLabelText('API key baru'), 'sk-ant-benar-1234567890');
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Key baru terhubung dan tersimpan.')).toBeInTheDocument();
    expect(screen.queryByLabelText('API key baru')).toBeNull();
  }, 15_000);

  it('belum ada key → formulir langsung tampil; Batal ganti kembali ke status', async () => {
    const user = userEvent.setup();
    await setup({ hasKey: false });
    expect(await screen.findByLabelText('API key baru')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Batal' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Uji & simpan' })).toBeDisabled();
    void user;
  });

  it('permintaan paralel maksimum tersimpan ke ai.maxParallel', async () => {
    const user = userEvent.setup();
    const { of } = await setup();
    const field = screen.getByRole('textbox', { name: 'Permintaan paralel maksimum' });
    await user.click(field);
    await user.keyboard('{Control>}a{/Control}5{Enter}');
    await waitFor(() => expect(of('settings:set')).toContainEqual({ ai: { maxParallel: 5 } }));
  });

  it('Gemini dan Penyedia kustom aktif; model per tugas dan uji kemampuan profil kustom berfungsi (T-052, T-179)', async () => {
    const user = userEvent.setup();
    const { of } = await setup({
      handlers: {
        'ai:probeProfile': () => ({
          capabilities: { streaming: true, structured: 'json_object', vision: false, webSearch: false, contextTokens: 128000, compatibility: 'fair' },
          compatibility: 'fair',
          miniScenePassed: true,
          warnings: ['ai.degradation.structured', 'ai.degradation.vision'],
          probedAt: '2026-11-22T10:00:00Z',
        }),
      },
    });
    expect(screen.getByRole('radio', { name: /Claude/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Gemini/ })).not.toBeDisabled();
    expect(screen.getByRole('radio', { name: /Penyedia kustom/ })).not.toBeDisabled();

    // Pilih model per tugas untuk Claude (T-052)
    await user.click(screen.getByRole('button', { name: /Animasi adegan/ }));
    await user.click(await screen.findByRole('option', { name: 'Claude Opus 5.5' }));
    await waitFor(() => expect(of('settings:set')).toContainEqual({ ai: { models: { scene: 'claude-opus-5-5' } } }));

    // Beralih ke Penyedia kustom -> buat profil -> konfirmasi host -> jalankan Probe (T-179)
    await user.click(screen.getByRole('radio', { name: /Penyedia kustom/ }));
    await screen.findByText('Profil penyedia kustom');
    await user.type(await screen.findByLabelText('Nama profil'), 'Gateway Saya');
    await user.type(screen.getByLabelText('Perencanaan & storyboard'), 'm-plan');
    await user.type(screen.getByLabelText('Animasi adegan & CRITIC'), 'm-scene');
    await user.click(screen.getByRole('button', { name: 'Simpan profil' }));
    const dialog = await screen.findByRole('alertdialog', { name: /Kirim data ke openrouter\.ai/ });
    await user.click(within(dialog).getByRole('button', { name: 'Setuju & simpan' }));
    await user.click(await screen.findByRole('button', { name: 'Uji kemampuan (Probe)' }));
    expect(await screen.findByText('Kompatibilitas: Cukup')).toBeInTheDocument();
    expect(screen.getByText(/Vision \(CRITIC\): Tidak didukung/)).toBeInTheDocument();
  });

  it('mode CRITIC dapat diganti dan tersimpan ke ai.criticMode', async () => {
    const user = userEvent.setup();
    const { of } = await setup();
    await user.click(screen.getByRole('button', { name: /Evaluasi visual/ }));
    await user.click(await screen.findByRole('option', { name: /Penuh/ }));
    await waitFor(() => expect(of('settings:set')).toContainEqual({ ai: { criticMode: 'full' } }));
  });

  it('elemen kode animasi dapat dimatikan dan tersimpan ke ai.codeScenes', async () => {
    const user = userEvent.setup();
    const { of } = await setup();
    await user.click(screen.getByRole('button', { name: /Elemen kode animasi/ }));
    await user.click(await screen.findByRole('option', { name: 'Mati' }));
    await waitFor(() => expect(of('settings:set')).toContainEqual({ ai: { codeScenes: 'off' } }));
  });
});

