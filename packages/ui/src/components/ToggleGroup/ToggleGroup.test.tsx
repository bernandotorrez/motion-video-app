import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { Key } from 'react-aria-components';
import { describe, expect, it } from 'vitest';
import { axe } from '../../test-utils';
import { ToggleButton, ToggleGroup } from './ToggleGroup';

function Demo({ mode = 'single' as 'single' | 'multiple' }) {
  const [sel, setSel] = useState<Set<Key>>(new Set(['9:16']));
  return (
    <ToggleGroup aria-label="Rasio video" selectionMode={mode} selectedKeys={sel} onSelectionChange={setSel}>
      <ToggleButton id="16:9">16:9</ToggleButton>
      <ToggleButton id="9:16">9:16</ToggleButton>
      <ToggleButton id="1:1">1:1</ToggleButton>
    </ToggleGroup>
  );
}

describe('ToggleGroup', () => {
  it('grup bernama; keadaan terpilih dibaca lewat aria-checked/aria-pressed', () => {
    render(<Demo />);
    expect(screen.getByRole('radiogroup', { name: 'Rasio video' })).toBeInTheDocument();
    const checked = screen.getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true');
    expect(checked.map((r) => r.textContent)).toEqual(['9:16']);
  });

  it('keyboard: Tab masuk grup sekali, panah memindah fokus (belum memilih), Spasi memilih (mode tunggal), Tab keluar', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <Demo />
        <button type="button">Sesudah</button>
      </div>,
    );
    await user.tab();
    expect(screen.getByRole('radio', { name: '16:9' })).toHaveFocus();
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(screen.getByRole('radio', { name: '1:1' })).toHaveFocus();
    expect(screen.getByRole('radio', { name: '9:16' })).toHaveAttribute('aria-checked', 'true');
    await user.keyboard(' ');
    expect(screen.getByRole('radio', { name: '1:1' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: '9:16' })).toHaveAttribute('aria-checked', 'false');
    await user.tab();
    expect(screen.getByRole('button', { name: 'Sesudah' })).toHaveFocus();
  });

  it('mode jamak: beberapa tombol bisa terpilih sekaligus (aria-pressed)', async () => {
    const user = userEvent.setup();
    render(<Demo mode="multiple" />);
    await user.click(screen.getByRole('button', { name: '1:1' }));
    expect(screen.getByRole('button', { name: '1:1' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '9:16' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('lolos axe (tunggal dan jamak)', async () => {
    const a = render(<Demo />);
    expect(await axe(a.container)).toHaveNoViolations();
    a.unmount();
    const b = render(<Demo mode="multiple" />);
    expect(await axe(b.container)).toHaveNoViolations();
  });
});
