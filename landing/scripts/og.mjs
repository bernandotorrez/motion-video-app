// Screenshots /og-card into public/og-image.png and the Geri favicon into apple-touch-icon.png.
// Needs a running dev server (npm run dev) and Playwright's Chromium (`npx playwright install chromium`).
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';

const base = process.env.OG_BASE_URL ?? 'http://localhost:4321';
const pub = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });

await page.goto(`${base}/og-card`, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important} *{animation:none!important}' });
await page.evaluate(() => document.fonts.ready);
await page.locator('[data-og]').screenshot({ path: pub('og-image.png') });

await page.setViewportSize({ width: 180, height: 180 });
const svg = (await readFile(pub('favicon.svg'), 'utf8')).replace('<svg ', '<svg width="180" height="180" ')
  // iOS masks the corners itself, so the touch icon must be full-bleed.
  .replace('rx="16"', 'rx="0"');
await page.setContent(`<style>html,body{margin:0}svg{display:block}</style>${svg}`);
await page.screenshot({ path: pub('apple-touch-icon.png'), clip: { x: 0, y: 0, width: 180, height: 180 } });

await browser.close();
console.log('og-image.png + apple-touch-icon.png written');
