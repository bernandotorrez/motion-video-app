import { GEMINI_MODELS, CLAUDE_MODELS } from '@gerak/ai';
import { Settings } from '@gerak/ipc-contract';
import { buildRecipeScene, DEFAULT_RECIPE_THEME, makeContext } from '@gerak/themes';
import { describe, expect, it, vi } from 'vitest';
import {
  buildProviderFromSettings,
  listModelsForSettings,
  probeAndSaveProfile,
  resolveModelsForSettings,
} from './providerFactory';

function makeValidMiniScene() {
  const full = buildRecipeScene(
    'quote-kinetic',
    { quote: 'Halo Dunia' },
    makeContext({ aspect: '16:9', durationInFrames: 90, fps: 30 }),
    { id: 's1', storyboardId: 'sb-1', name: 'Probe' },
  );
  const raw = JSON.stringify(full).replace(/\$[a-z0-9-]+/gi, (m) => DEFAULT_RECIPE_THEME.colors[m.slice(1)] ?? '#ffffff');
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  delete parsed['id'];
  delete parsed['storyboardId'];
  delete parsed['generatedBy'];
  delete parsed['validation'];
  return parsed;
}

function mockFetch(responder: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => responder(String(input), init)) as unknown as typeof fetch;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const customProfile = {
  id: 'openrouter-1',
  name: 'OpenRouter',
  protocol: 'openai-chat' as const,
  baseUrl: 'https://openrouter.ai/api/v1',
  models: { plan: 'm-plan', scene: 'm-scene', edit: 'm-edit', light: 'm-light' },
};

describe('providerFactory (T-051, T-052, T-177, T-178)', () => {
  it('membangun GoogleProvider untuk settings google dan memilih model Gemini', async () => {
    const s = Settings.parse({ ai: { provider: 'google' } });
    const fetch = mockFetch(() => json({ models: [{ name: 'models/gemini-2.5-pro', displayName: 'Gemini 2.5 Pro' }] }));
    const secrets = { get: vi.fn(async () => 'AIza-test-secret-123456') };

    const provider = await buildProviderFromSettings(s, secrets, { fetch });
    expect(provider.id).toBe('google');
    expect(resolveModelsForSettings(s, 'balanced')).toEqual({
      plan: GEMINI_MODELS.flash,
      scene: GEMINI_MODELS.pro,
      edit: GEMINI_MODELS.flash,
      light: GEMINI_MODELS.flashLite,
    });

    const list = await listModelsForSettings(s, secrets, {}, { fetch });
    expect(list.source).toBe('api');
    expect(list.models[0]?.id).toBe('gemini-2.5-pro');
  });

  it('listModels jatuh ke daftar statis saat offline / tanpa key', async () => {
    const s = Settings.parse({ ai: { provider: 'anthropic' } });
    const secrets = { get: vi.fn(async () => undefined) };
    const list = await listModelsForSettings(s, secrets, {});
    expect(list.source).toBe('static');
    expect(list.models.some((m) => m.id === CLAUDE_MODELS.sonnet)).toBe(true);
  });

  it('model lokal http://localhost boleh tanpa API key, endpoint https remote wajib punya key', async () => {
    const localProfile = { ...customProfile, id: 'ollama', baseUrl: 'http://localhost:11434/v1' };
    const sLocal = Settings.parse({ ai: { provider: 'custom', activeProfileId: 'ollama', profiles: [localProfile] } });
    const sRemote = Settings.parse({ ai: { provider: 'custom', activeProfileId: 'openrouter-1', profiles: [customProfile] } });
    const emptySecrets = { get: vi.fn(async () => undefined) };

    const pLocal = await buildProviderFromSettings(sLocal, emptySecrets);
    expect(pLocal.id).toBe('openai-compat');
    await expect(buildProviderFromSettings(sRemote, emptySecrets)).rejects.toThrow();
  });

  it('probeAndSaveProfile menguji kapabilitas dan menyimpan hasil probe ke settings', async () => {
    let stored = Settings.parse({
      ai: { provider: 'custom', activeProfileId: 'openrouter-1', profiles: [customProfile] },
    });
    const settingsApi = {
      get: () => stored,
      set: (patch: { ai: { profiles: typeof stored.ai.profiles } }) => {
        stored = Settings.parse({ ...stored, ai: { ...stored.ai, profiles: patch.ai.profiles } });
        return stored;
      },
    };
    const fetch = mockFetch((url, init) => {
      if (url.endsWith('/models')) {
        return json({ data: [{ id: 'm-scene', name: 'Scene Model', context_length: 128000 }] });
      }
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      if (body['stream']) {
        return new Response('data: {"choices":[{"delta":{"content":"OK"}}]}\n\ndata: {"choices":[{"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n', {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        });
      }
      const schemaName = (body['response_format'] as { json_schema?: { name?: string } } | undefined)?.json_schema?.name;
      if (schemaName === 'VisionProbe') {
        return json({ choices: [{ message: { content: '{"color":"red"}' }, finish_reason: 'stop' }] });
      }
      if (schemaName === 'ProbeCheck') {
        return json({ choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }] });
      }
      return json({
        choices: [
          {
            message: {
              content: JSON.stringify(makeValidMiniScene()),
            },
            finish_reason: 'stop',
          },
        ],
      });
    });

    const secrets = { get: vi.fn(async () => 'sk-or-test-key-123456') };
    const result = await probeAndSaveProfile(settingsApi, secrets, 'openrouter-1', { fetch });
    expect(result.compatibility).toBe('good');
    expect(result.miniScenePassed).toBe(true);
    expect(stored.ai.profiles[0]?.probedAt).toBe(result.probedAt);
    expect(stored.ai.profiles[0]?.capabilities?.['compatibility']).toBe('good');
  });
});
