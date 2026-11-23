// @vitest-environment jsdom
import '../testSetup';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../../i18n';
import { BrandKitScreen } from './BrandKitScreen';

describe('BrandKitScreen (T-077)', () => {
  beforeEach(() => {
    window.gerak = {
      platform: 'darwin',
      invoke: vi.fn(async (channel: string, input: unknown) => {
        if (channel === 'brandKit:list') {
          return {
            ok: true,
            data: {
              kits: [
                {
                  id: 'bk-1',
                  name: 'Acme Brand',
                  palette: { primary: '#2563EB', secondary: '#1E293B', background: '#FFFFFF', text: '#0F172A', accent: '#F59E0B' },
                  fonts: { display: '"Plus Jakarta Sans", sans-serif', body: '"Plus Jakarta Sans", sans-serif' },
                  toneOfVoice: 'profesional akrab',
                  isDefault: true,
                },
              ],
            },
          };
        }
        if (channel === 'brandKit:save') return { ok: true, data: { kit: input } };
        if (channel === 'brandKit:delete') return { ok: true, data: { ok: true } };
        return { ok: true, data: undefined };
      }) as never,
      on: vi.fn(() => () => undefined),
    };
  });

  it('memuat daftar Brand Kit, memeriksa kontras WCAG, dan menyimpan pembaruan', async () => {
    const user = userEvent.setup();
    const i18n = await createI18n('id');
    render(
      <I18nextProvider i18n={i18n}>
        <BrandKitScreen />
      </I18nextProvider>,
    );

    expect(await screen.findByDisplayValue('Acme Brand')).toBeInTheDocument();
    expect(screen.getByText(/Kontras teks aman/)).toBeInTheDocument();

    // Ubah warna teks ke kelabu terang di atas putih -> gagal kontras
    const textInput = screen.getByLabelText('Warna teks');
    await user.clear(textInput);
    await user.type(textInput, '#E2E8F0');
    expect(screen.getByText(/Kontras rendah/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Simpan Brand Kit' }));
    await waitFor(() => expect(window.gerak.invoke).toHaveBeenCalledWith('brandKit:save', expect.anything()));
  });
});
