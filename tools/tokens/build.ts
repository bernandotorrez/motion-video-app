import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateThemeCss, generateTokensCss } from './generate.ts';
import { loadTokens } from './model.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const tokens = loadTokens(root);

const outputs: Record<string, string> = {
  'packages/ui/src/tokens.css': generateTokensCss(tokens),
  'packages/ui/src/theme.css': generateThemeCss(tokens),
};

const checkOnly = process.argv.includes('--check');
let stale = 0;
for (const [rel, content] of Object.entries(outputs)) {
  const file = resolve(root, rel);
  if (checkOnly) {
    if (!existsSync(file) || readFileSync(file, 'utf8') !== content) {
      console.error(`Usang: ${rel} tidak sama dengan hasil generate. Jalankan \`pnpm tokens:build\`.`);
      stale++;
    }
  } else {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    console.log(`ditulis ${rel}`);
  }
}
if (stale > 0) process.exit(1);
if (checkOnly) console.log('tokens:build --check OK — file generate sudah mutakhir.');
