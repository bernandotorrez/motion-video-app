import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Runner elemen code, dilayani main lewat `gerak-sandbox://runner/` dengan CSP sendiri (tanpa meta CSP renderer).
// Worker di-inline (blob) karena dokumen runner berorigin opaque dan tidak bisa memuat Worker dari URL.
export default defineConfig({
  root: resolve(__dirname, 'src/sandbox'),
  base: './',
  build: {
    outDir: resolve(__dirname, 'out/sandbox'),
    emptyOutDir: true,
    modulePreload: false,
    rollupOptions: { output: { entryFileNames: 'assets/runner-[hash].js', chunkFileNames: 'assets/runner-[hash].js' } },
  },
  // Worker KLASIK: module worker dari blob gagal dimuat di dokumen berorigin opaque (terbukti di E2E; spike memakai klasik).
  worker: { format: 'iife' },
});
