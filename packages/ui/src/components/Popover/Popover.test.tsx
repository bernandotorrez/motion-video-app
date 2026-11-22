import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { Button } from '../Button/Button';
import { Popover } from './Popover';

const setup = () =>
  render(
    <Popover trigger={<Button>Opsi tampilan</Button>} aria-label="Opsi tampilan">
      <label>
        Kecerahan <input type="range" />
      </label>
    </Popover>,
  );

describe('Popover', () => {
  it('terbuka dari pemicu dengan Enter; bernama; fokus masuk ke dalam', async () => {
    const user = userEvent.setup();
    setup();
    await user.tab();
    await user.keyboard('{Enter}');
    const d = await screen.findByRole('dialog', { name: 'Opsi tampilan' });
    expect(d).toContainElement(document.activeElement as HTMLElement);
  });

  it('Esc menutup dan fokus kembali ke pemicu', async () => {
    const user = userEvent.setup();
    setup();
    const trigger = screen.getByRole('button', { name: 'Opsi tampilan' });
    await user.click(trigger);
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await vi.waitFor(() => expect(trigger).toHaveFocus());
  });

  it('klik di luar menutup', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Opsi tampilan' }));
    await screen.findByRole('dialog');
    await user.click(document.body);
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('lolos axe saat terbuka', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Opsi tampilan' }));
    await screen.findByRole('dialog');
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
