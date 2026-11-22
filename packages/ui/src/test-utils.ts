import { configureAxe } from 'vitest-axe';

/**
 * axe untuk tes komponen di jsdom. Aturan `color-contrast` dimatikan karena jsdom tidak punya
 * layout/canvas; kontras diverifikasi oleh `pnpm tokens:check` (T-005) dan axe di browser nyata (galeri UI). Aturan `region` dimatikan:
 * komponen dirender sebagai potongan tanpa landmark halaman.
 */
export const axe = configureAxe({ rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
