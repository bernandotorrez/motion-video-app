import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from '../../test-utils';
import { Button } from '../Button/Button';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('judul sebagai heading, penyebab, satu aksi; ilustrasi disembunyikan dari pembaca layar', () => {
    const { container } = render(
      <EmptyState title="Belum ada proyek" description="Proyek yang kamu buat akan muncul di sini." action={<Button variant="primary">Buat video</Button>} illustration={<svg viewBox="0 0 10 10" />} />,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Belum ada proyek' })).toBeInTheDocument();
    expect(screen.getByText(/akan muncul di sini/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buat video' })).toBeInTheDocument();
    expect(container.querySelector('[aria-hidden="true"] svg')).not.toBeNull();
  });

  it('tingkat heading dapat diatur (agar urutan heading halaman tidak lompat)', () => {
    render(<EmptyState title="Kosong" description="x" headingLevel={3} />);
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
  });

  it('tanpa aksi dan tanpa ilustrasi tetap valid; lolos axe', async () => {
    const { container } = render(<EmptyState title="Tidak ada hasil" description="Coba kata kunci lain." />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });
});
