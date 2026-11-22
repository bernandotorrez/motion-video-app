import { fileURLToPath } from 'node:url';
import { contrastRatio } from './contrast.ts';
import { loadTokens, type Tokens } from './model.ts';
import { pairsFor, type Theme } from './pairs.ts';

export interface Failure {
  theme: Theme;
  fg: string;
  bg: string;
  ratio: number;
  min: number;
  why: string;
}

export function checkContrast(tokens: Tokens): { failures: Failure[]; checked: number } {
  const failures: Failure[] = [];
  let checked = 0;
  for (const theme of ['dark', 'light', 'hc'] as const) {
    const colors = tokens.themes[theme];
    for (const pair of pairsFor(theme)) {
      const fg = colors[pair.fg]?.value;
      const bg = colors[pair.bg]?.value;
      if (!fg || !bg) {
        failures.push({ theme, fg: pair.fg, bg: pair.bg, ratio: 0, min: pair.min, why: `token tidak ditemukan (${pair.why})` });
        continue;
      }
      checked++;
      const ratio = contrastRatio(fg, bg);
      if (ratio < pair.min) failures.push({ theme, fg: pair.fg, bg: pair.bg, ratio, min: pair.min, why: pair.why });
    }
  }
  return { failures, checked };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const { failures, checked } = checkContrast(loadTokens(root));
  if (failures.length > 0) {
    for (const f of failures) {
      console.error(
        `GAGAL [${f.theme}] ${f.fg} di atas ${f.bg}: ${f.ratio.toFixed(2)}:1 < ${f.min}:1 (${f.why})`,
      );
    }
    console.error(`\n${failures.length} dari ${checked} pasangan warna tidak lolos kontras.`);
    process.exit(1);
  }
  console.log(`tokens:check OK — ${checked} pasangan warna lolos kontras WCAG.`);
}
