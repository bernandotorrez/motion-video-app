import {
  AnthropicProvider,
  GoogleProvider,
  OpenAICompatProvider,
  defaultModelsFor,
  isModelTested,
  probeProviderCapabilities,
  staticModelsForProvider,
  type LLMProvider,
  type ProviderCapabilities,
  type QualityMode,
  type StageModels,
} from '@gerak/ai';
import { AppError, type AIProfileData, type ChannelOutput, type SettingsData } from '@gerak/ipc-contract';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export function isLocalProviderHost(baseUrl: string): boolean {
  try {
    return LOCAL_HOSTS.has(new URL(baseUrl).hostname);
  } catch {
    return false;
  }
}

export interface SecretReader {
  get(ref: `profile:${string}` | 'anthropic' | 'google' | 'elevenlabs'): Promise<string | undefined>;
}

export function activeCustomProfile(settings: SettingsData): AIProfileData | undefined {
  if (settings.ai.provider !== 'custom') return undefined;
  return settings.ai.profiles.find((p) => p.id === settings.ai.activeProfileId) ?? settings.ai.profiles[0];
}

function capabilitiesFromProfile(profile: AIProfileData): Partial<ProviderCapabilities> | undefined {
  const c = profile.capabilities;
  if (!c) return undefined;
  const out: Partial<ProviderCapabilities> = {};
  if (typeof c['streaming'] === 'boolean') out.streaming = c['streaming'];
  if (c['structured'] === 'json_schema' || c['structured'] === 'json_object' || c['structured'] === 'prompt_only') {
    out.structured = c['structured'];
  }
  if (typeof c['vision'] === 'boolean') out.vision = c['vision'];
  if (typeof c['webSearch'] === 'boolean') out.webSearch = c['webSearch'];
  if (typeof c['promptCaching'] === 'boolean') out.promptCaching = c['promptCaching'];
  if (typeof c['contextTokens'] === 'number') out.contextTokens = c['contextTokens'];
  return out;
}

export async function createProfileProvider(
  profile: AIProfileData,
  apiKey: string | undefined,
  options: { fetch?: typeof fetch | undefined } = {},
): Promise<LLMProvider> {
  const trimmed = apiKey?.trim() ?? '';
  if (!trimmed && !isLocalProviderHost(profile.baseUrl)) {
    throw new AppError('AUTH_INVALID', 'error.secrets.missing');
  }
  const common = {
    apiKey: trimmed,
    ...(profile.extraHeaders ? { extraHeaders: profile.extraHeaders } : {}),
    ...(options.fetch ? { fetch: options.fetch } : {}),
  };
  if (profile.protocol === 'anthropic-messages') {
    return new AnthropicProvider({ ...common, baseURL: profile.baseUrl });
  }
  const caps = capabilitiesFromProfile(profile);
  return new OpenAICompatProvider({
    ...common,
    baseUrl: profile.baseUrl,
    ...(caps ? { capabilities: caps } : {}),
  });
}

export async function buildProviderFromSettings(
  settings: SettingsData,
  secrets: SecretReader,
  options: { fetch?: typeof fetch | undefined } = {},
): Promise<LLMProvider> {
  const f = options.fetch ? { fetch: options.fetch } : {};
  if (settings.ai.provider === 'anthropic') {
    const apiKey = await secrets.get('anthropic');
    if (apiKey === undefined) throw new AppError('AUTH_INVALID', 'error.secrets.missing');
    return new AnthropicProvider({ apiKey, ...f });
  }
  if (settings.ai.provider === 'google') {
    const apiKey = await secrets.get('google');
    if (apiKey === undefined) throw new AppError('AUTH_INVALID', 'error.secrets.missing');
    return new GoogleProvider({ apiKey, ...f });
  }
  const profile = activeCustomProfile(settings);
  if (!profile) throw new AppError('VALIDATION', 'error.ai.profileMissing');
  const key = await secrets.get(`profile:${profile.id}`);
  return createProfileProvider(profile, key, options);
}

export function resolveModelsForSettings(settings: SettingsData, quality: QualityMode): StageModels {
  if (settings.ai.provider === 'custom') {
    const profile = activeCustomProfile(settings);
    if (profile) return { ...profile.models };
  }
  const defaults = defaultModelsFor(settings.ai.provider === 'google' ? 'google' : 'anthropic', quality);
  return {
    plan: settings.ai.models.plan ?? defaults.plan,
    scene: settings.ai.models.scene ?? defaults.scene,
    edit: settings.ai.models.edit ?? defaults.edit,
    light: settings.ai.models.light ?? defaults.light,
  };
}

export async function listModelsForSettings(
  settings: SettingsData,
  secrets: SecretReader,
  request: { provider?: 'anthropic' | 'google' | 'custom' | undefined; profileId?: string | undefined },
  options: { fetch?: typeof fetch | undefined } = {},
): Promise<ChannelOutput<'ai:listModels'>> {
  const providerKind = request.provider ?? settings.ai.provider;
  const f = options.fetch ? { fetch: options.fetch } : {};

  if (providerKind === 'custom') {
    const profile = (request.profileId ? settings.ai.profiles.find((p) => p.id === request.profileId) : undefined) ?? activeCustomProfile(settings);
    if (!profile) return { models: [], source: 'static' };
    try {
      const key = await secrets.get(`profile:${profile.id}`);
      const p = await createProfileProvider(profile, key, f);
      const apiModels = await p.listModels();
      if (apiModels.length > 0) {
        return {
          source: 'api',
          models: apiModels.map((m) => ({
            ...m,
            ...(isModelTested('custom', m.id) ? { testedCompatibility: isModelTested('custom', m.id)!.compatibility } : {}),
          })),
        };
      }
    } catch {
      // Fall back to model names configured in the profile
    }
    const configured = [...new Set([profile.models.plan, profile.models.scene, profile.models.edit, profile.models.light, ...(profile.models.vision ? [profile.models.vision] : [])])];
    return {
      source: 'static',
      models: configured.map((id) => ({ id, displayName: id })),
    };
  }

  const builtin = providerKind === 'google' ? 'google' : 'anthropic';
  try {
    const key = await secrets.get(builtin);
    if (key) {
      const provider = builtin === 'google' ? new GoogleProvider({ apiKey: key, ...f }) : new AnthropicProvider({ apiKey: key, ...f });
      const apiModels = await provider.listModels();
      if (apiModels.length > 0) {
        return {
          source: 'api',
          models: apiModels.map((m) => ({
            ...m,
            ...(isModelTested(builtin, m.id) ? { testedCompatibility: isModelTested(builtin, m.id)!.compatibility } : {}),
          })),
        };
      }
    }
  } catch {
    // Offline/invalid key: kembalikan daftar statis
  }

  return {
    source: 'static',
    models: staticModelsForProvider(builtin).map((m) => ({
      ...m,
      ...(isModelTested(builtin, m.id) ? { testedCompatibility: isModelTested(builtin, m.id)!.compatibility } : {}),
    })),
  };
}

export async function probeAndSaveProfile(
  settingsApi: { get(): SettingsData; set(patch: { ai: { profiles: AIProfileData[] } }): Promise<SettingsData> | SettingsData },
  secrets: SecretReader,
  profileId: string,
  options: { fetch?: typeof fetch | undefined } = {},
): Promise<ChannelOutput<'ai:probeProfile'>> {
  const current = settingsApi.get();
  const idx = current.ai.profiles.findIndex((p) => p.id === profileId);
  if (idx < 0) throw new AppError('NOT_FOUND', 'error.ai.profileMissing');
  const profile = current.ai.profiles[idx]!;
  const key = await secrets.get(`profile:${profile.id}`);
  const provider = await createProfileProvider(profile, key, options);
  const report = await probeProviderCapabilities(provider, {
    planModel: profile.models.plan,
    sceneModel: profile.models.scene,
    visionModel: profile.models.vision ?? profile.models.scene,
  });

  // Gabungkan harga isian manual bila endpoint tidak melaporkannya
  const prevPricing = profile.capabilities?.['pricing'];
  const capabilitiesRecord: Record<string, unknown> = {
    ...report.capabilities,
    ...(report.capabilities.pricing === undefined && prevPricing !== undefined ? { pricing: prevPricing } : {}),
    compatibility: report.compatibility,
    miniScenePassed: report.miniScenePassed,
    warnings: report.warnings,
  };

  const nextProfiles = current.ai.profiles.map((p, i) =>
    i === idx ? { ...p, capabilities: capabilitiesRecord, probedAt: report.probedAt } : p,
  );
  await settingsApi.set({ ai: { profiles: nextProfiles } });

  return {
    capabilities: capabilitiesRecord,
    compatibility: report.compatibility,
    miniScenePassed: report.miniScenePassed,
    warnings: report.warnings,
    probedAt: report.probedAt,
  };
}
