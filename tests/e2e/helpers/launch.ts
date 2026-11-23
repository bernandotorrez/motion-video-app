import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';

const appDir = resolve(__dirname, '../../../apps/desktop');
const electronPath = createRequire(join(appDir, 'package.json'))('electron') as string;

export interface LaunchedApp {
  app: ElectronApplication;
  page: Page;
  /** Folder userData terisolasi milik instance ini (log, pengaturan, …). */
  userData: string;
}

export interface LaunchOptions {
  env?: Record<string, string>;
  /** Siapkan isi folder userData (mis. berkas settings rusak) sebelum aplikasi dijalankan. */
  prepareUserData?: (dir: string) => void;
  /** Pakai folder userData yang sudah ada (mis. membuka ulang aplikasi untuk menguji persistensi). */
  userDataDir?: string;
  /**
   * Lewati onboarding dengan menulis `settings.json` berisi `onboardingCompleted: true` sebelum aplikasi jalan (bawaan `true`).
   * Tidak berlaku bila `prepareUserData`/`userDataDir` diberikan (pemanggil mengatur sendiri). Spek onboarding memakai `false`.
   */
  onboarded?: boolean;
  /** Argumen Chromium tambahan, mis. `--lang=id` agar bahasa UI deterministik (bukan bahasa OS runner). */
  args?: string[];
}

/** Menjalankan aplikasi hasil build (`pnpm --filter @gerak/desktop build`) dengan userData terisolasi. */
export async function launchApp(options: LaunchOptions = {}): Promise<LaunchedApp> {
  const userData = options.userDataDir ?? mkdtempSync(join(tmpdir(), 'gerak-e2e-'));
  if (options.onboarded !== false && !options.prepareUserData && !options.userDataDir) {
    writeFileSync(
      join(userData, 'settings.json'),
      JSON.stringify({ version: 1, onboardingCompleted: true, projectsDir: join(userData, 'Proyek') }),
    );
  }
  options.prepareUserData?.(userData);
  // Di Linux CI, sandbox Chromium butuh setuid helper; matikan hanya untuk uji otomatis.
  const sandboxArgs = process.env['CI'] && process.platform === 'linux' ? ['--no-sandbox'] : [];
  const app = await electron.launch({
    executablePath: electronPath,
    args: [appDir, `--user-data-dir=${userData}`, ...sandboxArgs, ...(options.args ?? [])],
    env: { ...(process.env as Record<string, string>), ...options.env },
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  return { app, page, userData };
}
