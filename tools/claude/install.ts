import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const ROOT = join(import.meta.dirname, '../..');
const SKILL_SRC_DIR = join(ROOT, 'apps/desktop/src/main/claudeCode');
const DESKTOP_DIR = join(ROOT, 'apps/desktop');
const TARGET_DIR = join(homedir(), '.claude', 'skills', 'gerak');

const args = new Set(process.argv.slice(2));
const force = args.has('--force');
const dryRun = args.has('--dry-run');
const skipMcp = args.has('--skill-only');

function writeAtomic(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}`;
  writeFileSync(tmp, content, 'utf8');
  renameSync(tmp, filePath);
}

function readSafe(filePath: string): string | undefined {
  try {
    return readFileSync(filePath, 'utf8');
  } catch {
    return undefined;
  }
}

function skillVersion(text: string): number | undefined {
  const m = /gerak-skill-version:\s*(\d+)\b/.exec(text.slice(0, 1024));
  return m ? Number(m[1]) : undefined;
}

function resolveElectronExe(): string | undefined {
  const candidates =
    process.platform === 'darwin'
      ? [
          join(DESKTOP_DIR, 'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'),
          join(ROOT, 'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'),
        ]
      : process.platform === 'win32'
        ? [join(DESKTOP_DIR, 'node_modules/electron/dist/electron.exe'), join(ROOT, 'node_modules/electron/dist/electron.exe')]
        : [join(DESKTOP_DIR, 'node_modules/electron/dist/electron'), join(ROOT, 'node_modules/electron/dist/electron')];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return undefined;
}

function quoteShellArg(arg: string): string {
  if (process.platform === 'win32') return `"${arg}"`;
  return `"${arg.replace(/[\\$`]/g, '\\$&')}"`;
}

function installSkillBundle(): void {
  const bundledSkill = readFileSync(join(SKILL_SRC_DIR, 'SKILL.md'), 'utf8');
  const bundledVer = skillVersion(bundledSkill) ?? 0;
  const targetSkill = join(TARGET_DIR, 'SKILL.md');
  const existing = readSafe(targetSkill);
  const existingVer = existing ? skillVersion(existing) : undefined;

  if (existing !== undefined && existing !== bundledSkill) {
    const isModified = existingVer === undefined || existingVer >= bundledVer;
    if (isModified && !force) {
      console.error(`[gerak:claude] ${targetSkill} sudah dimodifikasi secara lokal. Jalankan ulang dengan --force untuk menimpa (cadangan .bak dibuat otomatis).`);
      process.exit(1);
    }
    if (!dryRun) {
      writeAtomic(`${targetSkill}.bak`, existing);
      console.log(`[gerak:claude] Cadangan SKILL.md lama → ${targetSkill}.bak`);
    }
  }

  if (!dryRun) writeAtomic(targetSkill, bundledSkill);
  console.log(`[gerak:claude] ${dryRun ? '(dry-run) ' : ''}SKILL.md v${bundledVer} → ${targetSkill}`);

  const refSrcDir = join(SKILL_SRC_DIR, 'references');
  if (existsSync(refSrcDir)) {
    for (const file of readdirSync(refSrcDir).filter((f) => f.endsWith('.md')).sort()) {
      const src = readFileSync(join(refSrcDir, file), 'utf8');
      const dst = join(TARGET_DIR, 'references', file);
      if (!dryRun) writeAtomic(dst, src);
      console.log(`[gerak:claude] ${dryRun ? '(dry-run) ' : ''}references/${file} → ${dst}`);
    }
  }
}

function registerMcp(): void {
  const electronExe = resolveElectronExe();
  if (!electronExe) {
    console.warn('[gerak:claude] Biner Electron belum ditemukan. Jalankan `pnpm install && pnpm --filter @gerak/desktop build` dulu.');
    return;
  }
  const builtMain = join(DESKTOP_DIR, 'out/main/index.js');
  if (!existsSync(builtMain)) {
    console.warn('[gerak:claude] Build desktop belum ada (`apps/desktop/out/main/index.js`). Jalankan `pnpm --filter @gerak/desktop build` sebelum memakai MCP.');
  }

  const cmdArgs = ['mcp', 'add', '--scope', 'user', 'gerak', '--', electronExe, DESKTOP_DIR, '--mcp'];
  const printable = `claude mcp add --scope user gerak -- ${quoteShellArg(electronExe)} ${quoteShellArg(DESKTOP_DIR)} --mcp`;

  if (dryRun) {
    console.log(`[gerak:claude] (dry-run) Perintah MCP:\n  ${printable}`);
    return;
  }

  const probe = spawnSync('claude', ['--version'], { stdio: 'pipe', encoding: 'utf8' });
  if (probe.status !== 0) {
    console.log(`[gerak:claude] CLI \`claude\` tidak ditemukan di PATH. Setelah memasang Claude Code, jalankan:\n  ${printable}`);
    return;
  }

  // Hapus pendaftaran lama (bila ada) agar jalur biner selalu mutakhir, lalu daftarkan ulang.
  spawnSync('claude', ['mcp', 'remove', '--scope', 'user', 'gerak'], { stdio: 'ignore' });
  const added = spawnSync('claude', cmdArgs, { stdio: 'inherit' });
  if (added.status === 0) {
    console.log('[gerak:claude] Server MCP `gerak` terdaftar di Claude Code (--scope user).');
  } else {
    console.warn(`[gerak:claude] Gagal mendaftarkan MCP otomatis. Jalankan manual:\n  ${printable}`);
  }
}

installSkillBundle();
if (!skipMcp) registerMcp();
console.log('[gerak:claude] Selesai! Restart Claude Code lalu coba ketik: "Buatkan video Shorts 9:16 tentang ..."');
