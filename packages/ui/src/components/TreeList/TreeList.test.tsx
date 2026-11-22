import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { TreeList, type TreeNode } from './TreeList';

const items: TreeNode[] = [
  { id: 'a', textValue: 'Judul' },
  { id: 'g', textValue: 'Grup', children: [{ id: 'c1', textValue: 'Anak satu' }, { id: 'c2', textValue: 'Anak dua' }] },
  { id: 'b', textValue: 'Latar' },
];
const renderIt = (props: Partial<React.ComponentProps<typeof TreeList<TreeNode>>> = {}) =>
  render(<TreeList aria-label="Lapisan" items={items} renderItem={(i) => <span>{i.textValue}</span>} {...props} />);

describe('TreeList', () => {
  it('pohon bernama; baris bertingkat (aria-level) dengan cabang terbuka sejak awal', () => {
    renderIt();
    expect(screen.getByRole('treegrid', { name: 'Lapisan' })).toBeInTheDocument();
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(5);
    expect(rows.map((r) => r.getAttribute('aria-level'))).toEqual(['1', '1', '2', '2', '1']);
  });

  it('↑/↓ pindah baris, ← menutup cabang dan → membukanya', async () => {
    const user = userEvent.setup();
    renderIt();
    await user.tab();
    const rows = () => screen.getAllByRole('row');
    expect(rows()[0]).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(rows()[1]).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(rows()).toHaveLength(3);
    await user.keyboard('{ArrowRight}');
    expect(rows()).toHaveLength(5);
  });

  it('Spasi/Enter memilih; selectedId terkendali menandai baris', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    renderIt({ onSelectionChange });
    await user.tab();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    await user.keyboard(' ');
    expect(onSelectionChange).toHaveBeenLastCalledWith('c1');
  });

  it('selectedId terkendali', () => {
    renderIt({ selectedId: 'b' });
    expect(screen.getAllByRole('row').map((r) => r.getAttribute('aria-selected'))).toEqual(['false', 'false', 'false', 'false', 'true']);
  });

  it('onItemKeyDown menerima id baris yang fokus', async () => {
    const user = userEvent.setup();
    const seen: string[] = [];
    renderIt({ onItemKeyDown: (e, id) => void seen.push(`${id}:${e.altKey ? 'Alt+' : ''}${e.key}`) });
    await user.tab();
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{Alt>}{ArrowUp}{/Alt}');
    await user.keyboard('{F2}');
    expect(seen).toEqual(expect.arrayContaining(['g:Alt+ArrowUp', 'g:F2']));
  });

  it('lolos axe', async () => {
    const { container } = renderIt();
    expect(await axe(container)).toHaveNoViolations();
  });
});
