import { AnthropicProvider, ElevenLabsTtsProvider, GoogleProvider, type LLMProvider } from '@gerak/ai';
import type { SettingsData } from '@gerak/ipc-contract';
import { registerSecretTester } from '../secrets/secretTesters';
import { createProfileProvider } from './providerFactory';

export type ProviderFactory = (apiKey: string) => Pick<LLMProvider, 'testKey'>;

/** Menghubungkan `secrets:test` ke adapter penyedia (Anthropic, Google Gemini, ElevenLabs TTS, dan profil kustom). */
export function registerProviderTesters(
  factories: {
    anthropic?: ProviderFactory;
    google?: ProviderFactory;
    elevenlabs?: ProviderFactory;
    settings?: () => SettingsData;
    fetch?: typeof fetch | undefined;
  } = {},
): void {
  const f = factories.fetch ? { fetch: factories.fetch } : {};
  const anthropic = factories.anthropic ?? ((apiKey) => new AnthropicProvider({ apiKey, ...f }));
  const google = factories.google ?? ((apiKey) => new GoogleProvider({ apiKey, ...f }));
  const elevenlabs = factories.elevenlabs ?? ((apiKey) => new ElevenLabsTtsProvider({ apiKey, ...f }));

  registerSecretTester('anthropic', (key) => anthropic(key).testKey());
  registerSecretTester('google', (key) => google(key).testKey());
  registerSecretTester('elevenlabs', (key) => elevenlabs(key).testKey());
  registerSecretTester('profile', async (key, ref) => {
    const profileId = ref.slice('profile:'.length);
    const profile = factories.settings?.().ai.profiles.find((p) => p.id === profileId);
    if (!profile) return { ok: false, reason: 'error.ai.profileMissing' };
    try {
      const provider = await createProfileProvider(profile, key, f);
      return await provider.testKey();
    } catch {
      return { ok: false, reason: 'error.secrets.testFailed' };
    }
  });
}
