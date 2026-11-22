import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../test-utils';
import { PromptBox, type PromptBoxProps } from './PromptBox';

function Demo(props: Partial<PromptBoxProps> & { initial?: string }) {
  const [v, setV] = useState(props.initial ?? '');
  return <PromptBox label="Ide video" value={v} onChange={setV} onSubmit={() => undefined} {...props} />;
}

describe('PromptBox', () => {
  it('label terhubung; mengetik memperbarui nilai; Enter membuat baris baru', async () => {
    const user = userEvent.setup();
    render(<Demo />);
    const box = screen.getByLabelText('Ide video');
    await user.click(box);
    await user.keyboard('baris satu{Enter}baris dua');
    expect(box).toHaveValue('baris satu\nbaris dua');
  });

  it('Ctrl+Enter dan Cmd+Enter memanggil onSubmit (tanpa menambah baris); Enter biasa tidak', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Demo onSubmit={onSubmit} initial="halo" />);
    const box = screen.getByLabelText('Ide video');
    await user.click(box);
    await user.keyboard('{Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
    await user.keyboard('{Control>}{Enter}{/Control}');
    await user.keyboard('{Meta>}{Enter}{/Meta}');
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(box).toHaveValue('halo\n');
  });

  it('isSubmitting: kotak tidak bisa diubah dan Ctrl+Enter diabaikan', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Demo onSubmit={onSubmit} isSubmitting initial="x" />);
    const box = screen.getByLabelText('Ide video');
    expect(box).toBeDisabled();
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('penghitung tampil sebagai teks dan batas maxLength dihormati', async () => {
    const user = userEvent.setup();
    render(<Demo maxLength={10} counterLabel={(n, m) => `${n} dari ${m} karakter`} />);
    expect(screen.getByText('0 dari 10 karakter')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Ide video'));
    await user.keyboard('abcdefghijklmno');
    expect(screen.getByLabelText('Ide video')).toHaveValue('abcdefghij');
    expect(screen.getByText('10 dari 10 karakter')).toBeInTheDocument();
  });

  it('petunjuk terhubung lewat aria-describedby; galat menandai aria-invalid', () => {
    render(<Demo hint="Ctrl+Enter untuk membuat" errorMessage="Brief masih kosong" />);
    const box = screen.getByLabelText('Ide video');
    expect(box).toHaveAttribute('aria-invalid', 'true');
    const described = box.getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)?.textContent).join(' ');
    expect(described).toContain('Ctrl+Enter untuk membuat');
    expect(described).toContain('Brief masih kosong');
  });

  it('lolos axe', async () => {
    const { container } = render(<Demo hint="petunjuk" counterLabel={(n, m) => `${n}/${m}`} placeholder="Tulis idemu" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
