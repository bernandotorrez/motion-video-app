#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const desktopReq = createRequire(join(repoRoot, 'apps/desktop/package.json'));
const { createServer } = await import(pathToFileURL(desktopReq.resolve('vite')).href);

function parseArgs(argv) {
  let profileId;
  let configPath;
  let suite = false;
  let offline = false;
  let outFile;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--profile') profileId = argv[++i];
    else if (argv[i] === '--config') configPath = argv[++i];
    else if (argv[i] === '--suite') suite = true;
    else if (argv[i] === '--offline') offline = true;
    else if (argv[i] === '--out') outFile = argv[++i];
  }
  return { profileId, configPath, suite, offline, outFile };
}

function defaultSettingsPath() {
  const appData = process.env['APPDATA'] ?? join(process.env['HOME'] ?? '.', 'Library', 'Application Support');
  return join(appData, 'Gerak Studio', 'settings.json');
}

const args = parseArgs(process.argv.slice(2));
const server = await createServer({
  root: repoRoot,
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'silent',
});

try {
  const {
    AnthropicProvider,
    createOfflineEvalProvider,
    EVAL_BRIEFS,
    formatEvalMarkdownReport,
    GoogleProvider,
    OpenAICompatProvider,
    probeProviderCapabilities,
    runEvalSuite,
  } = await server.ssrLoadModule(resolve(repoRoot, 'packages/ai/src/index.ts'));

  if (args.suite) {
    let provider;
    let label = 'offline-replay';
    if (args.offline || !process.env['GERAK_EVAL_KEY']) {
      provider = createOfflineEvalProvider();
    } else if (process.env['GERAK_EVAL_PROVIDER'] === 'google') {
      provider = new GoogleProvider({ apiKey: process.env['GERAK_EVAL_KEY'] });
      label = 'google-gemini';
    } else {
      provider = new AnthropicProvider({ apiKey: process.env['GERAK_EVAL_KEY'] });
      label = 'anthropic-claude';
    }
    const report = await runEvalSuite(provider, EVAL_BRIEFS, { modelLabel: label });
    const md = formatEvalMarkdownReport(report);
    if (args.outFile) writeFileSync(resolve(repoRoot, args.outFile), md, 'utf8');
    console.log(md);
    process.exitCode = report.validRatePct >= 98 ? 0 : 1;
  } else if (!args.profileId) {
    console.error(
      'Pemakaian: pnpm eval:ai --suite [--offline] [--out report.md]  ATAU  pnpm eval:ai --profile <id> [--config <settings.json>]',
    );
    process.exitCode = 1;
  } else {
    const settingsFile = args.configPath ?? defaultSettingsPath();
    if (!existsSync(settingsFile)) {
      console.error(`Berkas pengaturan tidak ditemukan: ${settingsFile}`);
      process.exitCode = 1;
    } else {
      const settings = JSON.parse(readFileSync(settingsFile, 'utf8'));
      const profile = settings?.ai?.profiles?.find((p) => p.id === args.profileId);
      if (!profile) {
        console.error(`Profil kustom "${args.profileId}" tidak ditemukan di ${settingsFile}`);
        process.exitCode = 1;
      } else {
        const apiKey = process.env['GERAK_EVAL_KEY'] ?? '';
        const provider =
          profile.protocol === 'anthropic-messages'
            ? new AnthropicProvider({ apiKey, baseURL: profile.baseUrl, extraHeaders: profile.extraHeaders })
            : new OpenAICompatProvider({ apiKey, baseURL: profile.baseUrl, extraHeaders: profile.extraHeaders });

        const report = await probeProviderCapabilities(provider, {
          planModel: profile.models.plan,
          sceneModel: profile.models.scene,
          visionModel: profile.models.vision ?? profile.models.scene,
        });

        console.log(JSON.stringify({ profileId: profile.id, name: profile.name, ...report }, null, 2));
      }
    }
  }
} finally {
  await server.close();
}
