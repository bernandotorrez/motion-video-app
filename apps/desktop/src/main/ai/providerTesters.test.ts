import { describe, expect, it, vi } from 'vitest';
import { findSecretTester } from '../secrets/secretTesters';
import { registerProviderTesters } from './providerTesters';

describe('registerProviderTesters', () => {
  it('menghubungkan ref "anthropic" ke testKey adapter dengan key tersimpan', async () => {
    const testKey = vi.fn(async () => ({ ok: false, reason: 'error.secrets.invalidKey' }));
    const factory = vi.fn(() => ({ testKey }));
    registerProviderTesters({ anthropic: factory });
    const tester = findSecretTester('anthropic');
    expect(tester).toBeDefined();
    expect(await tester!('sk-ant-123456789', 'anthropic')).toEqual({ ok: false, reason: 'error.secrets.invalidKey' });
    expect(factory).toHaveBeenCalledWith('sk-ant-123456789');
  });

  it('menghubungkan ref "google" dan profil kustom "profile:<id>" ke adapter masing-masing', async () => {
    const googleFactory = vi.fn(() => ({ testKey: async () => ({ ok: true }) }));
    registerProviderTesters({
      anthropic: () => ({ testKey: async () => ({ ok: true }) }),
      google: googleFactory,
    });
    const gTester = findSecretTester('google');
    expect(gTester).toBeDefined();
    expect(await gTester!('AIza-test-key', 'google')).toEqual({ ok: true });
    expect(googleFactory).toHaveBeenCalledWith('AIza-test-key');

    const pTester = findSecretTester('profile:x');
    expect(pTester).toBeDefined();
    expect(await pTester!('key', 'profile:x')).toEqual({ ok: false, reason: 'error.ai.profileMissing' });
  });
});
