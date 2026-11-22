import { AnthropicProvider, type LLMProvider } from '@gerak/ai';
import { registerSecretTester } from '../secrets/secretTesters';

export type ProviderFactory = (apiKey: string) => Pick<LLMProvider, 'testKey'>;

/** Menghubungkan `secrets:test` ke adapter penyedia. Factory disuntik agar bisa dites tanpa jaringan. */
export function registerProviderTesters(factories: { anthropic?: ProviderFactory; fetch?: typeof fetch | undefined } = {}): void {
  const anthropic = factories.anthropic ?? ((apiKey) => new AnthropicProvider({ apiKey, ...(factories.fetch ? { fetch: factories.fetch } : {}) }));
  registerSecretTester('anthropic', (key) => anthropic(key).testKey());
  // google, elevenlabs, dan profil kustom didaftarkan oleh adapternya (T-051, T-0xx TTS, profil kustom).
}
