import { describe, expect, it } from 'vitest';
import { computeWindow } from './useWindow';

const base = { rowHeight: 100, viewportHeight: 500 };

describe('computeWindow', () => {
  it('500 proyek, 4 kolom, awal daftar: hanya ±baris terlihat + overscan', () => {
    const w = computeWindow({ ...base, count: 500, columns: 4, scrollTop: 0 });
    expect(w.rows).toBe(125);
    expect(w.totalHeight).toBe(12_500);
    expect(w.start).toBe(0);
    expect(w.end).toBe(5 + 3);
  });
  it('di tengah: jendela bergeser dan tetap kecil', () => {
    const w = computeWindow({ ...base, count: 500, columns: 4, scrollTop: 5000 });
    expect(w.start).toBe(50 - 3);
    expect(w.end).toBe(50 + 5 + 3);
    expect((w.end - w.start) * 4).toBeLessThan(60);
  });
  it('di ujung bawah: jendela dijepit ke jumlah baris', () => {
    const w = computeWindow({ ...base, count: 500, columns: 4, scrollTop: 99_999 });
    expect(w.end).toBe(125);
    expect(w.start).toBeLessThan(125);
  });
  it('kolom ≥ 1; jumlah baris membulat ke atas; kosong = 0 baris; scroll negatif diabaikan', () => {
    expect(computeWindow({ ...base, count: 10, columns: 0, scrollTop: 0 }).columns).toBe(1);
    expect(computeWindow({ ...base, count: 10, columns: 4, scrollTop: 0 }).rows).toBe(3);
    const empty = computeWindow({ ...base, count: 0, columns: 4, scrollTop: 0 });
    expect([empty.rows, empty.start, empty.end, empty.totalHeight]).toEqual([0, 0, 0, 0]);
    expect(computeWindow({ ...base, count: 50, columns: 1, scrollTop: -40 }).start).toBe(0);
  });
});
