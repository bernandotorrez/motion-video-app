import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from '../../test-utils';
import { IllustratedTile, TILE_NAMES } from './IllustratedTile';

describe('IllustratedTile', () => {
  it('merender kelima tile dengan aria-hidden dan viewBox 0 0 48 48', () => {
    for (const name of TILE_NAMES) {
      const { container } = render(<IllustratedTile name={name} />);
      const tile = container.querySelector('[data-gk-tile]');
      expect(tile).toHaveAttribute('aria-hidden', 'true');
      expect(tile).toHaveAttribute('data-gk-tile', name);
      const svg = tile?.querySelector('svg');
      expect(svg).toHaveAttribute('viewBox', '0 0 48 48');
      expect(svg).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('lolos axe', async () => {
    const { container } = render(
      <div>
        {TILE_NAMES.map((name) => (
          <IllustratedTile key={name} name={name} />
        ))}
      </div>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
