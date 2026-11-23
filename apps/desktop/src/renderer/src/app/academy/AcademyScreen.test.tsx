// @vitest-environment jsdom
import '../testSetup';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it } from 'vitest';
import { createI18n } from '../../i18n';
import { AcademyScreen } from './AcademyScreen';

const i18n = await createI18n('id');

beforeEach(() => {
  localStorage.clear();
});

describe('AcademyScreen (T-171)', () => {
  it('menampilkan 12 pelajaran yang dapat dipilih lewat klik atau keyboard, menyimpan progres, dan coach mark menutup pada Escape', async () => {
    const user = userEvent.setup();
    render(
      <I18nextProvider i18n={i18n}>
        <AcademyScreen />
      </I18nextProvider>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Akademi' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('0 dari 12 pelajaran selesai');

    // Pilih pelajaran lewat keyboard ArrowDown
    const firstLesson = screen.getByRole('button', { name: '1. Hook 3 Detik Pertama' });
    firstLesson.focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('heading', { level: 2, name: '2. Hierarki Tipografi' })).toBeInTheDocument();

    // Tandai selesai
    await user.click(screen.getByRole('button', { name: 'Tandai selesai' }));
    expect(screen.getByRole('status')).toHaveTextContent('1 dari 12 pelajaran selesai');

    // Coach mark muncul & bisa ditutup via Escape tanpa trap fokus
    const coachBtn = screen.getByRole('button', { name: 'Buka coach mark' });
    await user.click(coachBtn);
    expect(screen.getByTestId('academy-coach-mark')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('academy-coach-mark')).not.toBeInTheDocument();
    expect(coachBtn).toHaveFocus();
  });
});
