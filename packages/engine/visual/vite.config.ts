import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Halaman uji visual engine: merender satu kasus pada satu frame, dipotret oleh Playwright.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  server: { port: 5179, strictPort: true, host: '127.0.0.1' },
});
