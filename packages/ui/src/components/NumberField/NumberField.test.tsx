import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { NumberField } from './NumberField';

describe('NumberField', () => {
  it('label terhubung; ↑/↓ ±step; nilai dijepit ke min/max', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<NumberField label="Durasi (dtk)" defaultValue={5} minValue={1} maxValue={8} onChange={onChange} />);
    const input = screen.getByRole('textbox', { name: /Durasi/ }) as HTMLInputElement;
    await user.tab();
    expect(input).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(input.value).toBe('6');
    expect(onChange).toHaveBeenLastCalledWith(6);
    await user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}');
    expect(input.value).toBe('8');
    await user.keyboard('{ArrowDown}');
    expect(input.value).toBe('7');
  });

  it('Shift+↑/↓ = ±10 × step (dijepit), tanpa menggeser kursor/menggulir', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<NumberField label="Ukuran" defaultValue={50} minValue={0} maxValue={100} step={2} onChange={onChange} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    await user.tab();
    await user.keyboard('{Shift>}{ArrowUp}{/Shift}');
    expect(input.value).toBe('70');
    await user.keyboard('{Shift>}{ArrowUp}{ArrowUp}{/Shift}');
    expect(input.value).toBe('100');
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
    expect(input.value).toBe('80');
    expect(onChange).toHaveBeenLastCalledWith(80);
  });

  it('mengetik angka lalu Enter/blur menetapkan; teks bukan angka dikembalikan', async () => {
    const user = userEvent.setup();
    render(<NumberField label="Jumlah" defaultValue={3} minValue={0} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    await user.click(input);
    await user.keyboard('{Control>}a{/Control}12{Enter}');
    expect(input.value).toBe('12');
    await user.keyboard('{Control>}a{/Control}abc');
    await user.tab();
    expect(input.value).toBe('12');
  });

  it('terkendali: value menentukan isi', () => {
    render(<NumberField label="X" value={42} onChange={() => undefined} />);
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('42');
  });

  it('tombol +/− bernama (dari RAC), tidak masuk urutan Tab, dan bekerja', async () => {
    const user = userEvent.setup();
    render(<NumberField label="Jumlah" defaultValue={1} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
    expect(buttons.every((b) => b.getAttribute('tabindex') === '-1')).toBe(true);
    expect(buttons.every((b) => (b.getAttribute('aria-label') ?? b.getAttribute('aria-labelledby') ?? '').length > 0)).toBe(true);
    await user.click(buttons[0]!);
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('2');
  });

  it('galat dan deskripsi terhubung; suffix dekoratif disembunyikan dari pembaca layar', () => {
    render(<NumberField label="Durasi (dtk)" suffix="dtk" description="Antara 1 dan 8" errorMessage="Terlalu lama" />);
    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    const described = input.getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)?.textContent).join(' ');
    expect(described).toContain('Antara 1 dan 8');
    expect(described).toContain('Terlalu lama');
    expect(screen.getByText('dtk').getAttribute('aria-hidden')).toBe('true');
  });

  it('nonaktif tidak bisa diubah; lolos axe', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <div>
        <NumberField label="Aktif" defaultValue={1} />
        <NumberField label="Mati" defaultValue={7} isDisabled />
        <NumberField label="Galat" defaultValue={7} errorMessage="Salah" />
      </div>,
    );
    const off = screen.getByRole('textbox', { name: 'Mati' }) as HTMLInputElement;
    expect(off).toBeDisabled();
    await user.click(off);
    expect(off.value).toBe('7');
    expect(await axe(container)).toHaveNoViolations();
  });
});
