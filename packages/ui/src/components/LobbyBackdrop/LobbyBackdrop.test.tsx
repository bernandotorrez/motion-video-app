import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from '../../test-utils';
import { LobbyBackdrop } from './LobbyBackdrop';

describe('LobbyBackdrop', () => {
  it('merender bintang statis dan gelombang lembut dengan aria-hidden', () => {
    const { container } = render(<LobbyBackdrop />);
    const root = container.querySelector('[data-gk-lobby-backdrop]');
    expect(root).toHaveAttribute('aria-hidden', 'true');
    expect(root?.querySelector('[data-gk-lobby-stars]')).not.toBeNull();
    expect(root?.querySelector('[data-gk-lobby-waves]')).not.toBeNull();
  });

  it('lolos axe', async () => {
    const { container } = render(
      <div className="relative isolate">
        <LobbyBackdrop />
        <p>Konten lobi</p>
      </div>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
