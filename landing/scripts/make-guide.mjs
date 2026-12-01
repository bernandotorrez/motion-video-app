// Builds the Indonesian usage guide PDF (A4) from landing/guide/panduan.html.
// Usage: node scripts/make-guide.mjs  → landing/guide/panduan-cara-pakai-gerak-studio.pdf
// Needs Chromium via playwright-core (landing devDependency) and internet for Google Fonts.
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = dirname(fileURLToPath(import.meta.url));
const GUIDE = join(HERE, '..', 'guide');
const GERI = join(homedir(), 'Documents/motion-video-app/design/assets/geri');

// Inline the mascot SVGs without duplicate ids/aria attributes (several copies share one page).
const geri = (name) =>
  readFileSync(join(GERI, `geri-${name}.svg`), 'utf8')
    .replace(/<title[^>]*>[\s\S]*?<\/title>|<desc[^>]*>[\s\S]*?<\/desc>/g, '')
    .replace(/ (role|aria-labelledby)="[^"]*"/g, '')
    .replace(' width="240" height="200"', '');
const logo = readFileSync(join(HERE, '..', 'public', 'favicon.svg'), 'utf8');
// Where buyers download the zip (R2 custom domain). Override with GUIDE_DOWNLOAD_URL if it moves.
const DOWNLOAD_URL = process.env.GUIDE_DOWNLOAD_URL || 'https://unduh.gerakstudio.web.id/gerak-studio-motion-direct-v1.0.0.zip';

let html = readFileSync(join(GUIDE, 'panduan.html'), 'utf8');
const parts = {
  '@@LOGO@@': logo,
  '@@GERI_HELLO@@': geri('hello'),
  '@@GERI_POINT@@': geri('point'),
  '@@GERI_WOW@@': geri('wow'),
  '@@DOWNLOAD_URL@@': DOWNLOAD_URL,
};
for (const [key, value] of Object.entries(parts)) {
  if (!html.includes(key)) throw new Error(`placeholder ${key} not found`);
  html = html.split(key).join(value);
}
writeFileSync(join(GUIDE, 'panduan.built.html'), html);

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
const out = join(GUIDE, 'panduan-cara-pakai-gerak-studio.pdf');
await page.pdf({
  path: out,
  width: '210mm',
  height: '297mm',
  printBackground: true,
  preferCSSPageSize: true,
  margin: { top: 0, right: 0, bottom: 0, left: 0 },
});
// Report any page whose content spills past its A4 box (such text would be cut off).
const overflow = await page.evaluate(() =>
  [...document.querySelectorAll('.page')]
    .map((p, i) => ({ page: i + 1, over: Math.round(p.scrollHeight - p.clientHeight) }))
    .filter((p) => p.over > 1),
);
await browser.close();
console.log(`✓ ${out}`);
if (overflow.length) console.log('⚠ content taller than the page:', JSON.stringify(overflow));
