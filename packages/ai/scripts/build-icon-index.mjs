/**
 * Membangun indeks pencarian ikon (nama + tag) dari metadata Phosphor dan Tabler (keduanya MIT):
 *   pnpm --filter @gerak/ai icons:build
 * Hasil (`src/icons/data/icon-index.json`) di-commit agar runtime tidak bergantung pada paket ikon besar.
 * Jalankan ulang hanya saat memperbarui versi paket ikon.
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const out = join(here, '../src/icons/data/icon-index.json');

// Paket-paket ini tidak mengekspor package.json, jadi dicari lewat node_modules paket ini (pnpm: symlink).
const pkgDir = (name) => join(here, '../node_modules', name);
const phosphorDir = pkgDir('@phosphor-icons/core');
const tablerDir = pkgDir('@tabler/icons');
const { icons: phosphor } = await import(pathToFileURL(join(phosphorDir, 'dist/index.mjs')).href);
const tabler = require(join(tablerDir, 'icons.json'));

const clean = (tags) => [...new Set((tags ?? []).map((t) => String(t).toLowerCase().trim()).filter((t) => t && !t.startsWith('*')))].slice(0, 10);
const NAME = /^[a-z0-9-]{1,60}$/;

const entries = [];
for (const i of phosphor) if (NAME.test(i.name)) entries.push(['phosphor', i.name, clean([...i.tags, ...(i.categories ?? [])])]);
for (const i of Object.values(tabler)) if (NAME.test(i.name)) entries.push(['tabler', i.name, clean([...(i.tags ?? []), i.category])]);

const version = (dir) => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify({ sources: { phosphor: version(phosphorDir), tabler: version(tablerDir) }, icons: entries })}\n`);
console.log(`${entries.length} ikon → ${out}`);
