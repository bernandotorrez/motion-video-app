import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';
import type { Plugin } from 'vite';
import { buildCsp } from './src/shared/csp';

/** Menyisipkan CSP sebagai <meta> di semua halaman HTML renderer (versi longgar hanya untuk dev/HMR). */
function cspPlugin(): Plugin {
  return {
    name: 'gerak:csp',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const meta = `<meta http-equiv="Content-Security-Policy" content="${buildCsp({ dev: ctx.server !== undefined })}" />`;
        return html.replace('<head>', `<head>\n    ${meta}`);
      },
    },
  };
}

// Paket @gerak/* berada di devDependencies sehingga ikut dibundel (bukan di-externalize).
export default defineConfig({
  main: {
    build: {
      rollupOptions: { input: { index: resolve(__dirname, 'src/main/index.ts') } },
    },
  },
  preload: {
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/preload/index.ts'),
          render: resolve(__dirname, 'src/preload/render.ts'),
        },
      },
    },
  },
  renderer: {
    // root = src agar halaman UI dan render-runtime (offscreen) bisa jadi dua entry HTML.
    root: resolve(__dirname, 'src'),
    plugins: [react(), tailwindcss(), cspPlugin()],
    build: {
      rollupOptions: {
        input: {
          renderer: resolve(__dirname, 'src/renderer/index.html'),
          'render-runtime': resolve(__dirname, 'src/render-runtime/index.html'),
        },
      },
    },
  },
});
