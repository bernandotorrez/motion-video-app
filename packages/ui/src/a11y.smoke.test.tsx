import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axe } from './test-utils';

// Bukti bahwa infrastruktur tes komponen + axe benar-benar jalan: kasus lolos DAN kasus yang
// harus gagal. Komponen nyata ditambahkan di T-055.
describe('axe smoke test', () => {
  it('tombol dengan nama aksesibel lolos', async () => {
    const { container } = render(<button type="button">Buat storyboard</button>);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('tombol tanpa nama terdeteksi sebagai pelanggaran', async () => {
    const { container } = render(<button type="button" />);
    const results = await axe(container);
    expect(results.violations.map((v) => v.id)).toContain('button-name');
  });
});
