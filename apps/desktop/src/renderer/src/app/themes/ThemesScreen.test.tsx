// @vitest-environment jsdom
import '../testSetup';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ALL_THEMES } from '@gerak/themes';
import { createI18n } from '../../i18n';
import { homeOptionsStore } from '../home/homeOptions';
import { ThemesScreen } from './ThemesScreen';

describe('ThemesScreen (T-075)', () => {
  it('menampilkan seluruh 12 tema, filter kategori bekerja, dan memutar pratinjau pada hover (bukan di mode kurangi gerak)', async () => {
    const user = userEvent.setup();
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    document.documentElement.removeAttribute('data-reduced-motion');
    const i18n = await createI18n('id');

    try {
      render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <ThemesScreen />
          </MemoryRouter>
        </I18nextProvider>,
      );

      for (const theme of ALL_THEMES) {
        expect(screen.getByTestId(`theme-card-${theme.id}`)).toBeInTheDocument();
      }

      // Hover mengaktifkan pratinjau animasi
      const card = screen.getByTestId('theme-card-flat-2d');
      expect(card.getAttribute('data-animating')).toBe('false');
      fireEvent.mouseEnter(card);
      expect(card.getAttribute('data-animating')).toBe('true');

      // Dalam mode kurangi gerak, tidak boleh memutar animasi otomatis
      document.documentElement.setAttribute('data-reduced-motion', 'true');
      const card3d = screen.getByTestId('theme-card-isometric-3d');
      fireEvent.mouseEnter(card3d);
      expect(card3d.getAttribute('data-animating')).toBe('false');
      document.documentElement.removeAttribute('data-reduced-motion');

      // Filter kategori 3D
      await user.click(screen.getByRole('button', { name: '3D' }));
      expect(screen.getByTestId('theme-card-isometric-3d')).toBeInTheDocument();
      expect(screen.queryByTestId('theme-card-flat-2d')).toBeNull();

      // Klik "Gunakan tema ini" menyetel homeOptionsStore
      await user.click(screen.getAllByRole('button', { name: 'Gunakan tema ini' })[0]!);
      expect(homeOptionsStore.getSnapshot().themeId).toBe('isometric-3d');
    } finally {
      rafSpy.mockRestore();
      document.documentElement.removeAttribute('data-reduced-motion');
    }
  });
});
