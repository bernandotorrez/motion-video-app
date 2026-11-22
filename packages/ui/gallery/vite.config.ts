import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Galeri komponen: merender semua `*.stories.tsx` untuk dilihat manusia, dipotret per tema (Playwright), dan diperiksa axe di browser nyata.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), tailwindcss()],
  server: { port: 5180, strictPort: true, host: '127.0.0.1' },
});
