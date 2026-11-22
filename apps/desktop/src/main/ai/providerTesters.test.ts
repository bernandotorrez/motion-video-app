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

  it('penyedia yang belum punya adapter belum punya penguji', () => {
    registerProviderTesters({ anthropic: () => ({ testKey: async () => ({ ok: true }) }) });
    expect(findSecretTester('google')).toBeUndefined();
    expect(findSecretTester('profile:x')).toBeUndefined();
  });
});
