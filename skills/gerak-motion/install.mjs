#!/usr/bin/env node
/**
 * Gerak Motion Universal Installer (install.mjs)
 * Installs the standalone `gerak-motion` skill cleanly into:
 *   - Antigravity (~/.gemini/config/skills/gerak-motion)
 *   - Claude Code (~/.claude/skills/gerak-motion)
 *   - Gemini CLI  (~/.gemini/skills/gerak-motion)
 *   - ChatGPT desktop / Codex (~/.agents/skills/gerak-motion)
 * And installs its 2 lightweight runtime dependencies (playwright-core + msedge-tts).
 */
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE_DIR = dirname(fileURLToPath(import.meta.url));
const HOME = homedir();

const TARGETS = [
  { name: 'Antigravity', dir: join(HOME, '.gemini', 'config', 'skills', 'gerak-motion') },
  { name: 'Claude Code', dir: join(HOME, '.claude', 'skills', 'gerak-motion') },
  { name: 'Gemini CLI', dir: join(HOME, '.gemini', 'skills', 'gerak-motion') },
  { name: 'ChatGPT/Codex', dir: join(HOME, '.agents', 'skills', 'gerak-motion') },
];

// ChatGPT desktop/Codex reads both ~/.codex/skills and ~/.agents/skills, so an old copy in the
// former shows up as a second, stale gerak-motion.
const STALE_COPIES = [join(HOME, '.codex', 'skills', 'gerak-motion')];

const COPY_ITEMS = ['SKILL.md', 'package.json', 'install.mjs', 'lib', 'references', 'scripts', 'examples'];

function ensureDeps(dir) {
  if (existsSync(join(dir, 'node_modules', 'playwright-core')) && existsSync(join(dir, 'node_modules', 'msedge-tts'))) {
    return;
  }
  console.log(`  Installing runtime packages in ${dir}...`);
  execSync('npm install --omit=dev --no-audit --no-fund', { cwd: dir, stdio: 'inherit' });
}

function installTo(targetDir) {
  if (resolve(targetDir) === resolve(SOURCE_DIR)) {
    return; // Never delete/copy over self when run from an installed directory
  }
  mkdirSync(targetDir, { recursive: true });
  for (const item of COPY_ITEMS) {
    const src = join(SOURCE_DIR, item);
    const dst = join(targetDir, item);
    if (!existsSync(src)) continue;
    rmSync(dst, { recursive: true, force: true });
    cpSync(src, dst, { recursive: true });
  }
  // Share or install node_modules inside the installed skill folder so each agent has a self-contained copy
  if (existsSync(join(SOURCE_DIR, 'node_modules', 'playwright-core')) && existsSync(join(SOURCE_DIR, 'node_modules', 'msedge-tts'))) {
    cpSync(join(SOURCE_DIR, 'node_modules'), join(targetDir, 'node_modules'), { recursive: true });
  } else {
    ensureDeps(targetDir);
  }
}

console.log('=== Gerak Motion — Universal Skill Installer ===\n');
ensureDeps(SOURCE_DIR);

for (const t of TARGETS) {
  const abs = resolve(t.dir);
  installTo(abs);
  console.log(`✓ ${t.name.padEnd(13)} → ${abs}`);
}

for (const stale of STALE_COPIES) {
  if (existsSync(join(stale, 'SKILL.md'))) {
    rmSync(stale, { recursive: true, force: true });
    console.log(`✓ Salinan ganda dihapus → ${stale}`);
  }
}

console.log('\nSelesai! Sekarang kamu bisa langsung ketik di Antigravity / Claude Code / Gemini CLI / ChatGPT desktop / Codex:');
console.log('  "Bikinin video Reels kenapa Bulan selalu ngikutin kita pas naik mobil"');
console.log('\nOpsional — kalau mau sambung suara ElevenLabs:');
console.log(`  node "${join(TARGETS[0].dir, 'scripts', 'setup-elevenlabs.mjs')}" --key YOUR_ELEVENLABS_KEY`);
