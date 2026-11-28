import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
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

/** Perintah `claude mcp add`: terpaket = biner aplikasi; pengembangan = Electron + folder app (tanpa itu `--mcp` membuka Electron kosong). */
export function currentMcpCommand(): string | null {
  try {
    return app.isPackaged ? mcpAddCommand(app.getPath('exe'), process.platform) : mcpAddCommand(process.execPath, process.platform, [app.getAppPath()]);
  } catch {
    return null;
  }
}

export function registerClaudeCodeHandlers(): void {
  handle('claudeCode:status', () => {
    const home = homedir();
    const s = skillStatus(realFs, home, bundledSkill);
    return { state: s.state, ...(s.version !== undefined ? { version: s.version } : {}), bundledVersion: s.bundledVersion, targetPath: skillTargetPath(home), command: currentMcpCommand() };
  });
  handle('claudeCode:installSkill', ({ overwrite }) => {
    const result = installSkill(realFs, homedir(), bundledSkill, { overwrite: overwrite === true, references: BUNDLED_REFERENCES });
    if (result.written) logger.info('[claudeCode] skill dipasang', { backup: result.backupPath !== undefined });
    return result;
  });
}
