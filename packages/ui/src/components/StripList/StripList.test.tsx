import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { StripList, type StripItem } from './StripList';

const items: StripItem[] = [1, 2, 3].map((n) => ({ id: `s${n}`, textValue: `Adegan ${n}`, width: 120 }));
const renderIt = (props: Partial<React.ComponentProps<typeof StripList<StripItem>>> = {}) =>
  render(<StripList aria-label="Adegan" items={items} renderItem={(i) => <span>{i.textValue}</span>} {...props} />);

describe('StripList', () => {
  it('daftar bernama dengan satu baris per kartu; ←/→ memindah fokus; Tab hanya satu perhentian', async () => {
    const user = userEvent.setup();
    renderIt();
    expect(screen.getByRole('grid', { name: 'Adegan' })).toBeInTheDocument();
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(3);
    await user.tab();
    expect(rows[0]).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(rows[1]).toHaveFocus();
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(rows[0]).toHaveFocus();
  });

  it('Spasi memilih, Enter memicu aksi', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const onAction = vi.fn();
    renderIt({ onSelectionChange, onAction });
    await user.tab();
    await user.keyboard('{ArrowRight}');
    await user.keyboard(' ');
    expect(onSelectionChange).toHaveBeenLastCalledWith('s2');
    await user.keyboard('{Enter}');
    expect(onAction).toHaveBeenLastCalledWith('s2');
  });

  it('selectedId terkendali menandai kartu terpilih', () => {
    renderIt({ selectedId: 's3' });
    expect(screen.getAllByRole('row').map((r) => r.getAttribute('aria-selected'))).toEqual(['false', 'false', 'true']);
  });

  it('onItemKeyDown menerima id kartu yang fokus (Delete, Alt+panah, kurung siku)', async () => {
    const user = userEvent.setup();
    const seen: string[] = [];
    renderIt({ onItemKeyDown: (e, id) => void seen.push(`${id}:${e.altKey ? 'Alt+' : ''}${e.key}`) });
    await user.tab();
    await user.keyboard('{ArrowRight}');
    await user.keyboard('{Delete}]');
    await user.keyboard('{Alt>}{ArrowLeft}{/Alt}');
    expect(seen).toEqual(expect.arrayContaining(['s2:Delete', 's2:]', 's2:Alt+ArrowLeft']));
  });

  it('lolos axe', async () => {
    const { container } = renderIt();
    expect(await axe(container)).toHaveNoViolations();
  });
});
