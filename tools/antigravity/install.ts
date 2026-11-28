import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const ROOT = join(import.meta.dirname, '../..');
const SKILL_SRC_DIR = join(ROOT, 'apps/desktop/src/main/claudeCode');
const DESKTOP_DIR = join(ROOT, 'apps/desktop');
const PLUGIN_DIR = join(homedir(), '.gemini', 'config', 'plugins', 'gerak-studio');

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');

function writeAtomic(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}`;
  writeFileSync(tmp, content, 'utf8');
  renameSync(tmp, filePath);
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

const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <linearGradient id="gs-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1E293B"/>
      <stop offset="100%" stop-color="#0B1324"/>
    </linearGradient>
    <linearGradient id="gs-accent" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FFE066"/>
      <stop offset="55%" stop-color="#F59E0B"/>
      <stop offset="100%" stop-color="#EA580C"/>
    </linearGradient>
  </defs>
  <rect x="12" y="12" width="104" height="104" rx="26" fill="url(#gs-bg)" stroke="#F59E0B" stroke-width="3.5"/>
  <path d="M30 74 Q46 50 66 64 T98 44" fill="none" stroke="#38BDF8" stroke-width="5" stroke-linecap="round" opacity="0.85"/>
  <polygon points="52,40 90,64 52,88" fill="url(#gs-accent)" stroke="#FFFBEB" stroke-width="3" stroke-linejoin="round"/>
  <circle cx="96" cy="40" r="5" fill="#FFFBEB"/>
</svg>
`;

const PLUGIN_JSON = {
  name: 'gerak-studio',
  displayName: 'Gerak Studio',
  version: '1.0.0',
  description:
    'Direct, illustrate, voice, preview, and render studio-grade motion-graphic videos (MP4) using Gerak Studio via MCP.',
  logo: 'assets/logo.svg',
  author: 'Gerak Studio',
  repository: 'https://github.com/bernandotorrez/motion-video-app',
  suggestedPrompts: [
    'Buatkan video Shorts 9:16 30 detik gaya kawaii explainer tentang kenapa bulan mengikuti kita',
    'Buatkan video sejarah Nusantara 9:16 tentang kerajaan maritim Sriwijaya',
    'Buatkan explainer 3D isometrik tentang cara kerja mesin jet turbofan',
  ],
};

const PLUGIN_README = `# Gerak Studio Plugin (Antigravity & Gemini)

Bundles the **Gerak Motion-Graphics Director** skill (\`skills/gerak/\`) together with the local **Gerak Studio MCP Server** (\`mcp_config.json\`, 14 \`gerak_*\` tools).

## What It Provides
- **Skill**: \`gerak\` — 5 viral visual archetypes, studio SVG artbook, deterministic \`code\` mechanism patterns, and a strict 7-point visual QA rubric.
- **MCP Server**: \`gerak-studio\` — connects to Gerak Studio's headless deterministic engine (\`--mcp\`) for scene validation, PNG frame visual inspection (\`gerak_preview_frames\`), CC0 music/SFX & TTS voiceover (\`gerak_audio\`), and H.264 MP4 export (\`gerak_render\`).

## Updating
Run \`pnpm --filter @gerak/desktop build && pnpm antigravity:install\` from the \`motion-video-app\` repository.
`;

function buildAntigravitySkillMd(claudeSkillMd: string): string {
  // Sesuaikan bagian koneksi agar relevan untuk Antigravity & Gemini CLI sambil menjaga alur & alat 100% identik.
  return claudeSkillMd
    .replace(
      'description: Direct and render studio-grade motion-graphic videos (MP4) with Gerak Studio via MCP.',
      'description: Direct and render studio-grade motion-graphic videos (MP4) with Gerak Studio MCP (`gerak-studio`).',
    )
    .replace(
      /- Inside \*\*Gerak Studio → Settings → Claude Code\*\*.*restart Claude Code\./s,
      '- Ensure the **Gerak Studio** plugin is enabled (and its `gerak-studio` MCP server is connected in Antigravity / Gemini), or run `pnpm --filter @gerak/desktop build && pnpm antigravity:install` from the `motion-video-app` repo.',
    );
}

function main(): void {
  const electronExe = resolveElectronExe();
  if (!electronExe) {
    console.error('[gerak:antigravity] Biner Electron belum ditemukan. Jalankan `pnpm install && pnpm --filter @gerak/desktop build` dulu.');
    process.exit(1);
  }
  const builtMain = join(DESKTOP_DIR, 'out/main/index.js');
  if (!existsSync(builtMain)) {
    console.warn('[gerak:antigravity] Peringatan: `apps/desktop/out/main/index.js` belum ada. Jalankan `pnpm --filter @gerak/desktop build` agar MCP bisa berjalan.');
  }

  const mcpConfig = {
    mcpServers: {
      'gerak-studio': {
        command: electronExe,
        args: [DESKTOP_DIR, '--mcp'],
      },
    },
  };

  const claudeSkill = readFileSync(join(SKILL_SRC_DIR, 'SKILL.md'), 'utf8');
  const agySkill = buildAntigravitySkillMd(claudeSkill);

  const files: Array<[string, string]> = [
    [join(PLUGIN_DIR, 'plugin.json'), `${JSON.stringify(PLUGIN_JSON, null, 2)}\n`],
    [join(PLUGIN_DIR, 'mcp_config.json'), `${JSON.stringify(mcpConfig, null, 2)}\n`],
    [join(PLUGIN_DIR, 'README.md'), PLUGIN_README],
    [join(PLUGIN_DIR, 'assets', 'logo.svg'), LOGO_SVG],
    [join(PLUGIN_DIR, 'skills', 'gerak', 'SKILL.md'), agySkill],
  ];

  const refSrcDir = join(SKILL_SRC_DIR, 'references');
  if (existsSync(refSrcDir)) {
    for (const file of readdirSync(refSrcDir).filter((f) => f.endsWith('.md')).sort()) {
      files.push([join(PLUGIN_DIR, 'skills', 'gerak', 'references', file), readFileSync(join(refSrcDir, file), 'utf8')]);
    }
  }

  for (const [dst, content] of files) {
    if (!dryRun) writeAtomic(dst, content);
    console.log(`[gerak:antigravity] ${dryRun ? '(dry-run) ' : ''}${dst}`);
  }

  console.log(`[gerak:antigravity] Selesai! Plugin Gerak Studio (skill + MCP server \`gerak-studio\`) ${dryRun ? 'siap dipasang' : 'terpasang'} di ${PLUGIN_DIR}`);
}

main();
