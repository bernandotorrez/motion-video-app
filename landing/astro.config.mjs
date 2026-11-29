import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://gerakstudio.web.id',
  trailingSlash: 'ignore',
  compressHTML: true,
  build: { inlineStylesheets: 'auto' },
  integrations: [
    sitemap({
      // og-card is only a render target for the social preview image.
      filter: (page) => !page.includes('/og-card'),
    }),
  ],
});
