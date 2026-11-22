import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { axe } from '../../test-utils';
import { Button } from '../Button/Button';
import { Tooltip } from './Tooltip';

describe('Tooltip', () => {
  it('muncul saat FOKUS keyboard, terhubung lewat aria-describedby, dan Esc menutup', async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Simpan proyek" delay={0}>
        <Button>Simpan</Button>
      </Tooltip>,
    );
    expect(screen.queryByRole('tooltip')).toBeNull();
    await user.tab();
    const tip = await screen.findByRole('tooltip');
    expect(tip).toHaveTextContent('Simpan proyek');
    expect(screen.getByRole('button', { name: 'Simpan' })).toHaveAttribute('aria-describedby', tip.id);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('muncul saat hover', async () => {
    const user = userEvent.setup();
    // Modalitas global RAC masih "keyboard" dari tes sebelumnya; tooltip hover baru terbuka setelah interaksi pointer.
    await user.click(document.body);
    render(
      <Tooltip content="Bantuan" delay={0}>
        <Button>?</Button>
      </Tooltip>,
    );
    await user.hover(screen.getByRole('button'));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Bantuan');
  });

  it('lolos axe saat terbuka', async () => {
    const user = userEvent.setup();
    const { baseElement } = render(
      <Tooltip content="Label" delay={0}>
        <Button>Tombol</Button>
      </Tooltip>,
    );
    await user.tab();
    await screen.findByRole('tooltip');
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});
