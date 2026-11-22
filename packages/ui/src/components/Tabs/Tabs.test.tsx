import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { axe } from '../../test-utils';
import { Tab, TabList, TabPanel, Tabs } from './Tabs';

function Demo({ variant }: { variant?: 'line' | 'segmented' }) {
  return (
    <Tabs {...(variant ? { variant } : {})}>
      <TabList aria-label="Panel properti">
        <Tab id="look">Look</Tab>
        <Tab id="ambient">Ambient</Tab>
        <Tab id="audio" isDisabled>
          Audio
        </Tab>
        <Tab id="teks">Teks</Tab>
      </TabList>
      <TabPanel id="look">Isi look</TabPanel>
      <TabPanel id="ambient">Isi ambient</TabPanel>
      <TabPanel id="audio">Isi audio</TabPanel>
      <TabPanel id="teks">Isi teks</TabPanel>
    </Tabs>
  );
}

describe('Tabs', () => {
  it('tablist bernama, tab pertama terpilih, panelnya terlihat dan terhubung', () => {
    render(<Demo />);
    expect(screen.getByRole('tablist', { name: 'Panel properti' })).toBeInTheDocument();
    const look = screen.getByRole('tab', { name: 'Look' });
    expect(look).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Isi look');
    expect(look).toHaveAttribute('aria-controls', screen.getByRole('tabpanel').id);
  });

  it('←/→ memindah dan mengaktifkan tab, melewati yang nonaktif; Home/End ke ujung', async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.tab();
    expect(screen.getByRole('tab', { name: 'Look' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Ambient' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Isi ambient');
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Teks' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Look' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Teks' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Look' })).toHaveAttribute('aria-selected', 'true');
  });

  it('Tab dari tablist masuk ke panel (panel bisa difokus), bukan ke tab berikutnya', async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.tab();
    await user.tab();
    expect(screen.getByRole('tabpanel')).toHaveFocus();
  });

  it('klik memilih; tab nonaktif tidak bisa dipilih', async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('tab', { name: 'Audio' }));
    expect(screen.getByRole('tab', { name: 'Audio' })).toHaveAttribute('aria-selected', 'false');
    await user.click(screen.getByRole('tab', { name: 'Teks' }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Isi teks');
  });

  it.each(['line', 'segmented'] as const)('varian %s lolos axe', async (variant) => {
    const { container } = render(<Demo variant={variant} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
