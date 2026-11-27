import { join } from 'node:path';
import { app } from 'electron';
import { APP_ID, APP_NAME } from '../shared/appInfo';
import { registerAppHandlers } from './ipc/app.ipc';
import { registerLogHandlers } from './ipc/log.ipc';
import { resolveAIFetch } from './ai/aiFetch';
import { registerCostEstimateHandlers } from './ai/costEstimate.ipc';
import { registerPipelineHandlers } from './ai/pipeline.ipc';
import { registerVoiceHandlers } from './tts/voice.ipc';
import { registerBrandKitHandlers } from './brandKit/brandKit.ipc';
import { registerRenderHandlers } from './render/render.ipc';
import { registerThumbnailHandlers } from './thumbnails/thumbnails.ipc';
import { initUserLibrary, registerLibraryHandlers } from './library/library.ipc';
import { registerProviderTesters } from './ai/providerTesters';
import { initAssets, registerAssetHandlers } from './assets/assets.ipc';
import { initDatabase, registerUsageHandlers } from './db/db.ipc';
import { registerClaudeCodeHandlers } from './claudeCode/claudeCode.ipc';
import { initProjects, registerProjectHandlers } from './projects/projects.ipc';
import { initSecrets, registerSecretsHandlers } from './secrets/secrets.ipc';
import { initSettings, registerSettingsHandlers, settings } from './settings/settings.ipc';
import { initLogging, logger } from './logging/logger';
import { isMcpMode } from './mcp/mode';
import { startMcp } from './mcp/start';
import { installAssetProtocol, registerAssetScheme } from './protocol/assetProtocol';
import { installSandboxProtocol } from './protocol/sandboxProtocol';
import { registerAssetRoot } from './protocol/assetRoots';
import { installSecurityGuards } from './security/guards';
import { appWindows } from './windows/appWindows';
import { createMainWindow } from './windows/mainWindow';
import { createRenderWindow } from './windows/renderWindow';

const mcp = isMcpMode(process.argv);
app.setName(APP_NAME);
registerAssetScheme(); // harus sebelum app ready
initLogging({ mcp });
logger.info(mcp ? 'Gerak Studio (mode MCP) dimulai' : 'Gerak Studio dimulai', { versi: app.getVersion(), platform: process.platform });
installSecurityGuards();
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

if (mcp) {
  startMcp().catch((e: unknown) => {
    logger.error('[mcp] gagal start', e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
    app.quit();
  });
} else {
  startGui();
}

function startGui(): void {
  registerAppHandlers();
  registerLogHandlers();
  registerClaudeCodeHandlers();

  // Satu instance saja: membuka aplikasi kedua hanya memfokuskan jendela yang ada.
  if (!app.requestSingleInstanceLock()) {
    app.quit();
  } else {
    app.on('second-instance', () => {
      const win = appWindows()[0];
      if (!win) return;
      if (win.isMinimized()) win.restore();
      win.focus();
    });

    void app.whenReady().then(async () => {
      await initSettings();
      initDatabase();
      initProjects();
      registerProjectHandlers();
      initAssets();
      registerAssetHandlers();
      registerSettingsHandlers();
      registerCostEstimateHandlers();
      initSecrets();
      // Rekam/putar ulang AI (AI_RECORD/AI_REPLAY): hanya build non-produksi. Fixture ada di tests/fixtures/ai.
      const aiFetch = resolveAIFetch({ env: process.env, packaged: app.isPackaged, defaultDir: join(app.getAppPath(), '../../tests/fixtures/ai') });
      registerProviderTesters({ fetch: aiFetch, settings: () => settings().get() });
      registerSecretsHandlers();
      initUserLibrary();
      registerLibraryHandlers();
      registerPipelineHandlers({ fetch: aiFetch });
      registerVoiceHandlers({ fetch: aiFetch });
      registerBrandKitHandlers();
      registerRenderHandlers();
      registerThumbnailHandlers();
      registerUsageHandlers();
      installAssetProtocol();
      installSandboxProtocol();
      // Hook uji E2E: hanya di build non-produksi.
      const e2eRoot = process.env['GERAK_E2E_ASSET_ROOT'];
      if (!app.isPackaged && e2eRoot) registerAssetRoot('e2e', e2eRoot);
      // Playwright memanggil jendela render langsung dari proses main lewat `app.evaluate` (belum ada channel ekspor sampai T-088).
      if (!app.isPackaged && process.env['GERAK_E2E_TEST_HOOKS'] === '1') (globalThis as { __gerakTest?: unknown }).__gerakTest = { createRenderWindow };
      createMainWindow();
      app.on('activate', () => {
        if (appWindows().length === 0) createMainWindow();
      });
    });

    app.on('window-all-closed', () => {
      if (process.platform !== 'darwin') app.quit();
    });
  }
}
