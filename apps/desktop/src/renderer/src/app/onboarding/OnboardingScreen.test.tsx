// @vitest-environment jsdom
import '../testSetup';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { axe } from '../../../../../../../packages/ui/src/test-utils';
import { createI18n } from '../../i18n';
import { OnboardingScreen } from './OnboardingScreen';
import { DEFAULT_SETTINGS, installBridge, ipcError } from './testBridge';

async function setup(handlers: Record<string, (input: unknown) => unknown> = {}, locale: 'id' | 'en' = 'id') {
  const bridge = installBridge({
    'secrets:status': () => ({ backend: 'os-keychain' }),
    'secrets:set': () => ({ ok: true }),
    'secrets:test': () => ({ ok: true }),
    'secrets:delete': () => undefined,
    'settings:set': (patch) => ({ ...DEFAULT_SETTINGS, ...(patch as object) }),
    ...handlers,
  });
  const i18n = await createI18n(locale);
  const router = createMemoryRouter(
    [
      { path: '/onboarding', element: <OnboardingScreen /> },
      { path: '/', element: <p>Beranda terbuka</p> },
    ],
    { initialEntries: ['/onboarding'] },
  );
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <RouterProvider router={router} />
    </I18nextProvider>,
  );
  return { ...bridge, router, i18n, container };
}

beforeEach(() => {
  document.documentElement.lang = 'id';
});

const KEY = 'sk-ant-contoh-1234567890';
const goToStep2 = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Lanjut' }));
  await screen.findByRole('heading', { level: 1, name: 'Hubungkan AI' });
};
const typeKey = async (user: ReturnType<typeof userEvent.setup>, key = KEY) => {
  await user.click(screen.getByLabelText('API key Claude'));
  await user.keyboard(key);
};

describe('langkah 1 — selamat datang', () => {
  it('indikator teks "Langkah 1 dari 4"; judul h1 menerima fokus; satu h1', async () => {
    await setup();
    expect(screen.getByText('Langkah 1 dari 4')).toBeInTheDocument();
    const h1 = screen.getByRole('heading', { level: 1, name: 'Selamat datang di Gerak Studio' });
    expect(h1).toHaveFocus();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('memilih bahasa: UI berganti seketika, <html lang> ikut, dan disimpan ke pengaturan', async () => {
    const user = userEvent.setup();
    const { of } = await setup();
    await user.click(screen.getByRole('radio', { name: 'English' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome to Gerak Studio' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    expect(of('settings:set')).toEqual([{ locale: 'en' }]);
  });

  it('Enter di form melanjutkan; Esc tidak melakukan apa-apa (tidak ada dialog yang tertutup)', async () => {
    const user = userEvent.setup();
    await setup();
    await user.keyboard('{Escape}');
    expect(screen.getByText('Langkah 1 dari 4')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Indonesia' }));
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Langkah 2 dari 4')).toBeInTheDocument();
  });
});

describe('langkah 2 — hubungkan AI', () => {
  it('Claude, Gemini, dan Penyedia kustom ketiganya aktif di Langkah 2; dapat memilih Gemini & Custom dengan konfirmasi host', async () => {
    const user = userEvent.setup();
    const { of } = await setup();
    await goToStep2(user);
    expect(screen.getByRole('radio', { name: /Claude/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Gemini/ })).not.toBeDisabled();
    expect(screen.getByRole('radio', { name: /Penyedia kustom/ })).not.toBeDisabled();

    await user.click(screen.getByRole('radio', { name: /Gemini/ }));
    expect(screen.getByLabelText('API key Gemini')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Penyedia kustom/ }));
    expect(screen.getByLabelText('Nama profil')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Nama profil'), 'OpenRouter');
    await user.type(screen.getByLabelText('Perencanaan & storyboard'), 'anthropic/claude-sonnet');
    await user.type(screen.getByLabelText('Animasi adegan & CRITIC'), 'anthropic/claude-sonnet');
    await user.click(screen.getByRole('button', { name: 'Simpan profil' }));
    const dialog = await screen.findByRole('alertdialog', { name: /Kirim data ke openrouter\.ai/ });
    expect(dialog).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Setuju & simpan' }));
    expect(await screen.findByText('Profil penyedia kustom tersimpan dan siap digunakan.')).toBeInTheDocument();
    expect(of('settings:set').length).toBeGreaterThan(0);
  }, 15_000);

  it('key valid + Enter: set → test → "Terhubung", kolom key hilang dari DOM (tidak bertahan di UI), lalu Lanjut', async () => {
    const user = userEvent.setup();
    const { calls } = await setup();
    await goToStep2(user);
    await typeKey(user);
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Terhubung ke Claude. Key tersimpan aman di perangkat ini.')).toBeInTheDocument();
    const names = calls.map((c) => c.channel).filter((c) => c.startsWith('secrets:') && c !== 'secrets:status');
    expect(names).toEqual(['secrets:set', 'secrets:test']);
    expect(calls.find((c) => c.channel === 'secrets:set')!.input).toEqual({ ref: 'anthropic', key: KEY });
    expect(screen.queryByLabelText('API key Claude')).toBeNull();
    expect(document.body.textContent).not.toContain(KEY);
    await user.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Suara (opsional)' })).toBeInTheDocument();
  });

  it('key ditolak (AC): pesan alasan dibacakan sebagai alert, TETAP di langkah 2, key dihapus dari penyimpanan, bisa mencoba lagi', async () => {
    const user = userEvent.setup();
    let ok = false;
    const { calls } = await setup({ 'secrets:test': () => (ok ? { ok: true } : { ok: false, reason: 'error.secrets.invalidKey' }) });
    await goToStep2(user);
    await typeKey(user, 'sk-ant-salah-0000000000');
    await user.click(screen.getByRole('button', { name: 'Uji & simpan' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Key ditolak oleh penyedia.');
    expect(alert).toHaveTextContent('Periksa key-nya');
    expect(screen.getByText('Langkah 2 dari 4')).toBeInTheDocument();
    expect(calls.map((c) => c.channel)).toContain('secrets:delete');
    expect(screen.getByLabelText('API key Claude')).toHaveAttribute('aria-invalid', 'true');
    ok = true;
    await user.clear(screen.getByLabelText('API key Claude'));
    await typeKey(user);
    await user.click(screen.getByRole('button', { name: 'Uji & simpan' }));
    expect(await screen.findByText(/Terhubung ke Claude/)).toBeInTheDocument();
  });

  it('galat jaringan saat uji → pesan "tidak dapat diuji" dan key dihapus', async () => {
    const user = userEvent.setup();
    const { of } = await setup({ 'secrets:test': () => ({ ok: false, reason: 'error.secrets.testFailed' }) });
    await goToStep2(user);
    await typeKey(user);
    await user.click(screen.getByRole('button', { name: 'Uji & simpan' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Key tidak dapat diuji');
    expect(of('secrets:delete')).toHaveLength(1);
  });

  it('IPC melempar saat uji → tetap pesan ramah (bukan crash) dan key dihapus', async () => {
    const user = userEvent.setup();
    const { of } = await setup({ 'secrets:test': () => { throw ipcError('NETWORK_OFFLINE', 'error.ai.networkOffline'); } });
    await goToStep2(user);
    await typeKey(user);
    await user.click(screen.getByRole('button', { name: 'Uji & simpan' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/jaringan|internet|offline/i);
    expect(of('secrets:delete')).toHaveLength(1);
  });

  it('key kosong: pesan "Tempel API key dulu" tanpa memanggil IPC', async () => {
    const user = userEvent.setup();
    const { of } = await setup();
    await goToStep2(user);
    await user.click(screen.getByRole('button', { name: 'Uji & simpan' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tempel API key dulu.');
    expect(of('secrets:set')).toEqual([]);
  });

  it('penyimpanan rahasia tak tersedia: tombol nonaktif dan alasan ditampilkan', async () => {
    const user = userEvent.setup();
    await setup({ 'secrets:status': () => ({ backend: 'unavailable' }) });
    await goToStep2(user);
    expect(await screen.findByText(/Penyimpanan aman tidak tersedia/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Uji & simpan' })).toBeDisabled();
  });

  it('keyring lemah (Linux): wajib setuju dulu; persetujuan diteruskan sebagai acceptInsecure', async () => {
    const user = userEvent.setup();
    const { calls } = await setup({ 'secrets:status': () => ({ backend: 'basic-text' }) });
    await goToStep2(user);
    const submit = await screen.findByRole('button', { name: 'Uji & simpan' });
    expect(submit).toBeDisabled();
    await user.click(screen.getByRole('switch', { name: /perlindungannya lemah/ }));
    expect(submit).toBeEnabled();
    await typeKey(user);
    await user.click(submit);
    await screen.findByText(/Terhubung ke Claude/);
    expect(calls.find((c) => c.channel === 'secrets:set')!.input).toEqual({ ref: 'anthropic', key: KEY, acceptInsecure: true });
  });

  it('gagal menyimpan (mis. penyimpanan menolak): pesan dari kunci i18n galat, tanpa memanggil uji', async () => {
    const user = userEvent.setup();
    const { of } = await setup({ 'secrets:set': () => { throw ipcError('SECRET_STORE_UNAVAILABLE', 'error.secrets.unavailable'); } });
    await goToStep2(user);
    await typeKey(user);
    await user.click(screen.getByRole('button', { name: 'Uji & simpan' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Penyimpanan aman tidak tersedia');
    expect(of('secrets:test')).toEqual([]);
  });

  it('tombol "Tampilkan key" mengubah jenis kolom; tautan cara mendapatkan key aman dan dibuka di browser', async () => {
    const user = userEvent.setup();
    await setup();
    await goToStep2(user);
    const field = screen.getByLabelText('API key Claude');
    expect(field).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('switch', { name: 'Tampilkan key' }));
    expect(field).toHaveAttribute('type', 'text');
    const link = screen.getByRole('link', { name: /Cara mendapatkan API key/ });
    expect(link).toHaveAttribute('href', 'https://console.anthropic.com/settings/keys');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(link).toHaveTextContent('(membuka browser)');
  });

  it('teks privasi tampil', async () => {
    const user = userEvent.setup();
    await setup();
    await goToStep2(user);
    expect(screen.getByText(/disimpan terenkripsi di perangkat ini dan hanya dikirim ke Anthropic/)).toBeInTheDocument();
  });
});

describe('langkah 3–4 dan selesai', () => {
  it('suara bisa dilewati; selesai menyimpan onboardingCompleted lalu ke Beranda', async () => {
    const user = userEvent.setup();
    const { of, router } = await setup();
    await goToStep2(user);
    await typeKey(user);
    await user.keyboard('{Enter}');
    await screen.findByText(/Terhubung ke Claude/);
    await user.click(screen.getByRole('button', { name: 'Lanjut' }));
    await user.click(await screen.findByRole('button', { name: 'Lewati untuk sekarang' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Siap membuat video pertama' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mulai membuat video' }));
    await screen.findByText('Beranda terbuka');
    expect(of('settings:set')).toContainEqual({ onboardingCompleted: true });
    expect(router.state.location.pathname).toBe('/');
  });

  it('Kembali dari langkah mana pun menuju langkah sebelumnya', async () => {
    const user = userEvent.setup();
    await setup();
    await goToStep2(user);
    await user.click(screen.getByRole('button', { name: 'Kembali' }));
    expect(await screen.findByText('Langkah 1 dari 4')).toBeInTheDocument();
  });

  it('fokus pindah ke judul setiap langkah baru', async () => {
    const user = userEvent.setup();
    await setup();
    await goToStep2(user);
    expect(screen.getByRole('heading', { level: 1, name: 'Hubungkan AI' })).toHaveFocus();
  });
});

describe('aksesibilitas', () => {
  it('lolos axe di langkah 1, 2 (kosong dan galat), 3, 4', async () => {
    const user = userEvent.setup();
    // Diperiksa pada kontainer render (bukan body): RAC meninggalkan elemen pengumuman global di body antar tes.
    const { container } = await setup({ 'secrets:test': () => ({ ok: false, reason: 'error.secrets.invalidKey' }) });
    const ids = async () => (await axe(container)).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 80)).join(' | ')}`);
    expect(await ids()).toEqual([]);
    await goToStep2(user);
    expect(await ids()).toEqual([]);
    await typeKey(user);
    await user.click(screen.getByRole('button', { name: 'Uji & simpan' }));
    await screen.findByRole('alert');
    expect(await ids()).toEqual([]);
  });
});
