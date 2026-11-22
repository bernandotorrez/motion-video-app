import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { axe } from '../../test-utils';
import { MASCOT_EXPRESSIONS, Mascot } from './Mascot';

describe('Mascot', () => {
  it('merender keenam ekspresi dengan aria-hidden, viewBox 0 0 120 100, dan part-* dari aset final', () => {
    for (const expression of MASCOT_EXPRESSIONS) {
      const { container } = render(<Mascot expression={expression} />);
      const svg = container.querySelector('svg');
      expect(svg).not.toBeNull();
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      expect(svg).toHaveAttribute('focusable', 'false');
      expect(svg).toHaveAttribute('viewBox', '0 0 120 100');
      expect(svg?.hasAttribute('data-animate')).toBe(false);
      for (const part of ['part-tail', 'part-body-shadow', 'part-body', 'part-cheeks']) {
        expect(svg?.querySelector(`#${part}`), `${expression} missing #${part}`).not.toBeNull();
      }
    }
  });

  it('mempertahankan semua id part-* yang ada di berkas design/assets/geri/', () => {
    const dir = resolve(__dirname, '../../../../../design/assets/geri');
    for (const expression of MASCOT_EXPRESSIONS) {
      const raw = readFileSync(resolve(dir, `geri-${expression}.svg`), 'utf8');
      const expectedParts = [...raw.matchAll(/id="(part-[^"]+)"/g)].map((m) => m[1]);
      const { container } = render(<Mascot expression={expression} />);
      for (const id of expectedParts) {
        expect(container.querySelector(`#${id}`), `${expression} missing #${id}`).not.toBeNull();
      }
    }
  });

  it('animasi hanya aktif saat prop animate=true (event-driven)', () => {
    const { container, rerender } = render(<Mascot expression="wow" />);
    expect(container.querySelector('[data-gk-mascot]')).not.toHaveAttribute('data-animate');
    rerender(<Mascot expression="wow" animate />);
    expect(container.querySelector('[data-gk-mascot]')).toHaveAttribute('data-animate', 'true');
  });

  it('CSS menyembunyikan dekorasi di tema hc/forced-colors dan mematikan animasi di reduced-motion', () => {
    const css = readFileSync(resolve(__dirname, '../../base.css'), 'utf8');
    expect(css).toMatch(/\[data-theme='hc'\][\s\S]*\[data-gk-mascot\]/);
    expect(css).toMatch(/@media \(forced-colors: active\)[\s\S]*\[data-gk-mascot\]/);
    expect(css).toMatch(/\[data-reduced-motion='true'\] \[data-gk-mascot\]\[data-animate='true'\][\s\S]*animation:\s*none\s*!important/);
  });

  it('lolos axe untuk semua ekspresi', async () => {
    const { container } = render(
      <div>
        {MASCOT_EXPRESSIONS.map((expression) => (
          <Mascot key={expression} expression={expression} />
        ))}
      </div>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
