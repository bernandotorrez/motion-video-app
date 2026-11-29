import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { app } from 'electron';
import { handle } from '../ipc/router';
import { logger } from '../logging/logger';
import { mcpAddCommand } from './command';
import bundledSkill from './SKILL.md?raw';
import refCodeMechanisms from './references/code-mechanisms.md?raw';
import refStylesPlaybook from './references/styles-playbook.md?raw';
import refSvgArtbook from './references/svg-artbook.md?raw';
import refVisualQa from './references/visual-qa.md?raw';
import { installSkill, skillStatus, skillTargetPath, type SkillFs } from './skill';

const BUNDLED_REFERENCES: Readonly<Record<string, string>> = {
  'styles-playbook.md': refStylesPlaybook,
  'svg-artbook.md': refSvgArtbook,
  'code-mechanisms.md': refCodeMechanisms,
  'visual-qa.md': refVisualQa,
};

const ANTIGRAVITY_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <linearGradient id="gs-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1E293B"/><stop offset="100%" stop-color="#0B1324"/></linearGradient>
    <linearGradient id="gs-accent" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FFE066"/><stop offset="55%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#EA580C"/></linearGradient>
  </defs>
  <rect x="12" y="12" width="104" height="104" rx="26" fill="url(#gs-bg)" stroke="#F59E0B" stroke-width="3.5"/>
  <path d="M30 74 Q46 50 66 64 T98 44" fill="none" stroke="#38BDF8" stroke-width="5" stroke-linecap="round" opacity="0.85"/>
  <polygon points="52,40 90,64 52,88" fill="url(#gs-accent)" stroke="#FFFBEB" stroke-width="3" stroke-linejoin="round"/>
  <circle cx="96" cy="40" r="5" fill="#FFFBEB"/>
</svg>
`;

/** Berkas nyata: tulis atomik (berkas sementara lalu rename) agar skill tak pernah setengah tertulis. */
const realFs: SkillFs = {
  read(path) {
    try {
      return readFileSync(path, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw e;
    }
  },
  write(path, text) {
    const tmp = `${path}.tmp-${process.pid}`;
    writeFileSync(tmp, text, 'utf8');
    renameSync(tmp, path);
  },
  mkdirp: (dir) => void mkdirSync(dir, { recursive: true }),
};

function currentExeAndArgs(): { exe: string; args: string[] } {
  return app.isPackaged ? { exe: app.getPath('exe'), args: ['--mcp'] } : { exe: process.execPath, args: [app.getAppPath(), '--mcp'] };
}

/** Perintah `claude mcp add`: terpaket = biner aplikasi; pengembangan = Electron + folder app (tanpa itu `--mcp` membuka Electron kosong). */
export function currentMcpCommand(): string | null {
  try {
    return app.isPackaged ? mcpAddCommand(app.getPath('exe'), process.platform) : mcpAddCommand(process.execPath, process.platform, [app.getAppPath()]);
  } catch {
    return null;
  }
}

export const antigravityPluginDir = (home: string): string => join(home, '.gemini', 'config', 'plugins', 'gerak-studio');

function installAntigravityBundle(fs: SkillFs, home: string): void {
  const dir = antigravityPluginDir(home);
  const { exe, args } = currentExeAndArgs();
  const pluginJson = {
    name: 'gerak-studio',
    displayName: 'Gerak Studio',
    version: app.getVersion() || '1.0.0',
    description: 'Direct, illustrate, voice, preview, and render studio-grade motion-graphic videos (MP4) using Gerak Studio via MCP.',
    logo: 'assets/logo.svg',
    author: 'Gerak Studio',
    suggestedPrompts: [
      'Buatkan video Shorts 9:16 30 detik gaya kawaii explainer tentang kenapa bulan mengikuti kita',
      'Buatkan video sejarah Nusantara 9:16 tentang kerajaan maritim Sriwijaya',
      'Buatkan explainer 3D isometrik tentang cara kerja mesin jet turbofan',
    ],
  };
  const mcpConfig = { mcpServers: { 'gerak-studio': { command: exe, args } } };
  const agySkill = bundledSkill.replace(
    'description: Direct and render studio-grade motion-graphic videos (MP4) with Gerak Studio via MCP.',
    'description: Direct and render studio-grade motion-graphic videos (MP4) with Gerak Studio MCP (`gerak-studio`).',
  );

  const files: Array<[string, string]> = [
    [join(dir, 'plugin.json'), `${JSON.stringify(pluginJson, null, 2)}\n`],
    [join(dir, 'mcp_config.json'), `${JSON.stringify(mcpConfig, null, 2)}\n`],
    [join(dir, 'assets', 'logo.svg'), ANTIGRAVITY_LOGO_SVG],
    [join(dir, 'skills', 'gerak', 'SKILL.md'), agySkill],
    ...Object.entries(BUNDLED_REFERENCES).map(([name, text]) => [join(dir, 'skills', 'gerak', 'references', name), text] as [string, string]),
  ];

  for (const [dst, content] of files) {
    fs.mkdirp(join(dst, '..'));
    fs.write(dst, content);
  }
}

/** Mencari biner `claude` di jalur umum pengguna (penting saat aplikasi dibuka lewat klik ikon Finder/Start Menu). */
function findClaudeBinary(home: string): string {
  const candidates =
    process.platform === 'win32'
      ? [join(home, '.local', 'bin', 'claude.exe'), join(home, 'AppData', 'Roaming', 'npm', 'claude.cmd')]
      : [
          join(home, '.local', 'bin', 'claude'),
          join(home, '.claude', 'local', 'claude'),
          '/opt/homebrew/bin/claude',
          '/usr/local/bin/claude',
          join(home, '.npm-global', 'bin', 'claude'),
        ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return 'claude';
}

function tryRegisterClaudeMcp(home: string): boolean {
  try {
    const bin = findClaudeBinary(home);
    const { exe, args } = currentExeAndArgs();
    const extraDirs = [join(home, '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin'];
    const env = { ...process.env, PATH: [...extraDirs, process.env['PATH'] ?? ''].filter(Boolean).join(delimiter) };
    spawnSync(bin, ['mcp', 'remove', '--scope', 'user', 'gerak'], { env, stdio: 'ignore', timeout: 5000 });
    const res = spawnSync(bin, ['mcp', 'add', '--scope', 'user', 'gerak', '--', exe, ...args], { env, stdio: 'ignore', timeout: 8000 });
    return res.status === 0;
  } catch {
    return false;
  }
}

export function registerClaudeCodeHandlers(): void {
  handle('claudeCode:status', () => {
    const home = homedir();
    const s = skillStatus(realFs, home, bundledSkill);
    const agyDir = antigravityPluginDir(home);
    const agyInstalled = existsSync(join(agyDir, 'plugin.json')) && existsSync(join(agyDir, 'mcp_config.json'));
    return {
      state: s.state,
      ...(s.version !== undefined ? { version: s.version } : {}),
      bundledVersion: s.bundledVersion,
      targetPath: skillTargetPath(home),
      command: currentMcpCommand(),
      antigravityInstalled: agyInstalled,
      antigravityPath: agyDir,
    };
  });
  handle('claudeCode:installSkill', ({ overwrite }) => {
    const result = installSkill(realFs, homedir(), bundledSkill, { overwrite: overwrite === true, references: BUNDLED_REFERENCES });
    if (result.written) logger.info('[claudeCode] skill dipasang', { backup: result.backupPath !== undefined });
    return result;
  });
  handle('claudeCode:easySetup', ({ overwrite }) => {
    const home = homedir();
    const skillRes = installSkill(realFs, home, bundledSkill, { overwrite: overwrite === true, references: BUNDLED_REFERENCES });
    if (skillRes.reason === 'exists-modified') {
      return { claudeSkillOk: false, claudeMcpConnected: false, antigravityOk: false, reason: 'exists-modified' as const };
    }
    installAntigravityBundle(realFs, home);
    const mcpConnected = tryRegisterClaudeMcp(home);
    logger.info('[claudeCode] easySetup selesai', { mcpConnected, backup: skillRes.backupPath !== undefined });
    return {
      claudeSkillOk: true,
      claudeMcpConnected: mcpConnected,
      antigravityOk: true,
      ...(skillRes.backupPath ? { backupPath: skillRes.backupPath } : {}),
    };
  });
}
