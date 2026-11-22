// @vitest-environment jsdom
import './testSetup';
import { render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { describe, expect, it } from 'vitest';
import { createI18n } from '../i18n';
import { appRoutes } from './routes';
import { installBridge } from './onboarding/testBridge';

const i18n = await createI18n('id');

async function open(path: string, { completed, hasKey }: { completed: boolean; hasKey: boolean }) {
  installBridge({
    'settings:get': () => ({ locale: 'id', onboardingCompleted: completed }),
    'secrets:has': () => hasKey,
    'secrets:status': () => ({ backend: 'os-keychain' }),
    'project:list': () => [],
  });
  const router = createMemoryRouter(appRoutes({ onboarding: true }), { initialEntries: [path] });
  render(
    <I18nextProvider i18n={i18n}>
      <RouterProvider router={router} />
    </I18nextProvider>,
  );
  return router;
}

describe('OnboardingGate', () => {
  it('pengguna baru (belum selesai, tanpa key) di mana pun diarahkan ke onboarding; kerangka aplikasi tidak muncul', async () => {
    const router = await open('/projects', { completed: false, hasKey: false });
    expect(await screen.findByRole('heading', { level: 1, name: 'Selamat datang di Gerak Studio' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/onboarding');
    expect(screen.queryByRole('navigation', { name: 'Navigasi utama' })).toBeNull();
  });

  it('sementara memuat: hanya pesan status, tanpa layar yang berkedip', async () => {
    await open('/', { completed: false, hasKey: false });
    expect(screen.getByRole('status')).toHaveTextContent('Menyiapkan aplikasi');
    await screen.findByRole('heading', { level: 1 });
  });

  it('onboarding selesai → kerangka aplikasi dan layar yang diminta', async () => {
    const router = await open('/themes', { completed: true, hasKey: false });
    expect(await screen.findByRole('heading', { level: 1, name: 'Tema' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/themes');
    expect(screen.getByRole('navigation', { name: 'Navigasi utama' })).toBeInTheDocument();
  });

  it('sudah punya key (meski belum menandai selesai) → langsung ke aplikasi', async () => {
    await open('/', { completed: false, hasKey: true });
    expect(await screen.findByRole('heading', { level: 1, name: 'Mau bikin video apa hari ini?' })).toBeInTheDocument();
    expect(screen.queryByText(/Langkah \d dari 4/)).toBeNull();
  });

  it('membuka /onboarding saat sudah selesai → kembali ke Beranda', async () => {
    const router = await open('/onboarding', { completed: true, hasKey: true });
    expect(await screen.findByRole('heading', { level: 1, name: 'Mau bikin video apa hari ini?' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('gagal membaca status key dianggap belum punya key (aman: tampilkan onboarding)', async () => {
    installBridge({
      'settings:get': () => ({ locale: 'id', onboardingCompleted: false }),
      'secrets:has': () => {
        throw new Error('gagal');
      },
      'secrets:status': () => ({ backend: 'os-keychain' }),
    });
    const router = createMemoryRouter(appRoutes({ onboarding: true }), { initialEntries: ['/'] });
    render(
      <I18nextProvider i18n={i18n}>
        <RouterProvider router={router} />
      </I18nextProvider>,
    );
    expect(await screen.findByText('Langkah 1 dari 4')).toBeInTheDocument();
  });
});
