import type { Locale } from './index';

/** Format angka sesuai bahasa: 2073600 → "2.073.600" (id) atau "2,073,600" (en). */
export function formatNumber(value: number, locale: Locale, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(locale, options).format(value);
}

export function formatDate(date: Date, locale: Locale, options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(locale, options ?? { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

const UNITS: ReadonlyArray<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
];

/** "2 menit yang lalu" / "2 minutes ago". `now` dioper agar tes deterministik. */
export function formatRelative(date: Date, now: Date, locale: Locale): string {
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size || unit === 'second') return rtf.format(Math.round(seconds / size), unit);
  }
  return rtf.format(0, 'second');
}

/** "Rp 1.200": dibulatkan ke Rp 100 terdekat, titik ribuan gaya Indonesia di semua bahasa (mata uang tetap rupiah). */
export function formatRupiah(idr: number): string {
  if (!Number.isFinite(idr) || idr < 0) return '—';
  if (idr < 100) return '< Rp 100';
  return `Rp ${formatNumber(Math.round(idr / 100) * 100, 'id')}`;
}

/** Perkiraan waktu → menit utuh: batas bawah dibulatkan, batas atas ke atas; di bawah semenit ditulis terpisah. */
export function minutesLabel(seconds: { low: number; high: number }): { kind: 'under' } | { kind: 'single'; n: number } | { kind: 'range'; low: number; high: number } {
  if (!(seconds.high >= 60)) return { kind: 'under' };
  const low = Math.max(1, Math.round(seconds.low / 60));
  const high = Math.max(low, Math.ceil(seconds.high / 60));
  return low === high ? { kind: 'single', n: low } : { kind: 'range', low, high };
}
