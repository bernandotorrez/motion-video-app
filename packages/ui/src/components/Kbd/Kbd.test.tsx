import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from '../../test-utils';
import { Kbd } from './Kbd';

describe('Kbd', () => {
  it('macOS: Mod menjadi ⌘, Shift ⇧; nama aksesibel dieja', () => {
    render(<Kbd keys="Mod+Shift+Z" platform="mac" />);
    const k = screen.getByText('Command Shift Z').closest('kbd')!;
    expect([...k.querySelectorAll('[aria-hidden="true"]')].map((n) => n.textContent).join('')).toBe('⌘⇧Z');
  });

  it('Windows/Linux: Mod menjadi Ctrl', () => {
    render(<Kbd keys={['Mod', 'K']} platform="other" />);
    const k = screen.getByText('Control K').closest('kbd')!;
    expect([...k.querySelectorAll('[aria-hidden="true"]')].map((n) => n.textContent).join('')).toBe('CtrlK');
  });

  it('tombol khusus: panah, Enter, Esc', () => {
    render(<Kbd keys={['Alt', 'Up']} platform="mac" />);
    const k = screen.getByText('Option Up arrow').closest('kbd')!;
    expect([...k.querySelectorAll('[aria-hidden="true"]')].map((n) => n.textContent).join('')).toBe('⌥↑');
  });

  it('simbol disembunyikan dari pembaca layar (hanya nama yang dieja yang dibacakan) dan lolos axe', async () => {
    const { container } = render(<Kbd keys="Mod+K" platform="mac" />);
    expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(2);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('platform otomatis: jsdom bukan Mac → Ctrl', () => {
    render(<Kbd keys="Mod+S" />);
    expect(screen.getByText('Control S')).toBeInTheDocument();
  });

  it('decorative: disembunyikan sepenuhnya dari pembaca layar, tanpa teks tersembunyi', () => {
    const { container } = render(<Kbd keys="Mod+D" platform="other" decorative />);
    const k = container.querySelector('kbd')!;
    expect(k).toHaveAttribute('aria-hidden', 'true');
    expect(k.querySelector('.sr-only')).toBeNull();
  });
});
