import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { Switch } from './Switch';

describe('Switch', () => {
  it('role=switch dengan label; Spasi mengubah keadaan dan memanggil onChange', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Switch onChange={onChange}>Langsung jadi</Switch>);
    const sw = screen.getByRole('switch', { name: 'Langsung jadi' });
    expect(sw).not.toBeChecked();
    await user.tab();
    expect(sw).toHaveFocus();
    await user.keyboard(' ');
    expect(sw).toBeChecked();
    expect(onChange).toHaveBeenLastCalledWith(true);
    await user.keyboard(' ');
    expect(sw).not.toBeChecked();
  });

  it('klik pada label ikut mengubah', async () => {
    const user = userEvent.setup();
    render(<Switch>Takarir</Switch>);
    await user.click(screen.getByText('Takarir'));
    expect(screen.getByRole('switch')).toBeChecked();
  });

  it('terkendali dan nonaktif', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Switch isSelected isDisabled onChange={onChange}>Musik</Switch>);
    const sw = screen.getByRole('switch');
    expect(sw).toBeChecked();
    expect(sw).toBeDisabled();
    await user.click(sw);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('lolos axe', async () => {
    const { container } = render(
      <div>
        <Switch>A</Switch>
        <Switch defaultSelected>B</Switch>
        <Switch isDisabled>C</Switch>
      </div>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
