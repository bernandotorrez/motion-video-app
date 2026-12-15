#!/usr/bin/env node
/**
 * Installs the "Ternyata Begini Ya" channel skill next to gerak-motion in every agent that has it:
 * Antigravity, Claude Code, Gemini CLI, and ChatGPT desktop / Codex.
 * The skill finds gerak-motion as its sibling folder, so it is only installed where gerak-motion is.
 */
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE_DIR = dirname(fileURLToPath(import.meta.url));
const HOME = homedir();
const NAME = 'ternyata-begini-ya';
const COPY_ITEMS = ['SKILL.md', 'channel.json', 'install.mjs', 'references'];

const SKILL_ROOTS = [
  { name: 'Antigravity', dir: join(HOME, '.gemini', 'config', 'skills') },
  { name: 'Claude Code', dir: join(HOME, '.claude', 'skills') },
  { name: 'Gemini CLI', dir: join(HOME, '.gemini', 'skills') },
  { name: 'ChatGPT/Codex', dir: join(HOME, '.agents', 'skills') },
];

console.log('=== Ternyata Begini Ya — Channel Skill Installer ===\n');
let installed = 0;
for (const root of SKILL_ROOTS) {
  if (!existsSync(join(root.dir, 'gerak-motion', 'SKILL.md'))) {
    console.log(`- ${root.name.padEnd(13)} dilewati (gerak-motion belum terpasang di ${root.dir})`);
    continue;
  }
  const target = join(root.dir, NAME);
  if (resolve(target) === resolve(SOURCE_DIR)) continue;
  mkdirSync(target, { recursive: true });
  for (const item of COPY_ITEMS) {
    rmSync(join(target, item), { recursive: true, force: true });
    cpSync(join(SOURCE_DIR, item), join(target, item), { recursive: true });
  }
  installed++;
  console.log(`✓ ${root.name.padEnd(13)} → ${target}`);
}

if (!installed) {
  console.log('\ngerak-motion belum terpasang. Jalankan dulu: node ../gerak-motion/install.mjs');
  process.exit(1);
}
console.log('\nSelesai! Coba ketik: "Bikinin video untuk channel Ternyata Begini Ya tentang kenapa langit biru"');
