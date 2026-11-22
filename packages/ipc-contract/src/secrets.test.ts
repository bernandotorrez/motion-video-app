import { describe, expect, it } from 'vitest';
import { channels } from './channels';
import { CHANNEL_NAMES } from './names';
import { SecretRef, SecretValue } from './secrets';

const SECRET = 'sk-ant-api03-RAHASIA-1234567890';

describe('SecretRef', () => {
  it.each([['anthropic', true], ['google', true], ['elevenlabs', true], ['profile:openrouter', true], ['profile:a-1', true],
    ['profile:', false], ['profile:Huruf Besar', false], ['profile:../x', false], ['openai', false], ['', false]])('%s → %s', (v, ok) => {
    expect(SecretRef.safeParse(v).success).toBe(ok);
  });
});

describe('SecretValue', () => {
  it('memangkas spasi/baris baru di ujung (hasil tempel), menolak spasi di tengah dan yang terlalu pendek/panjang', () => {
    expect(SecretValue.parse(`  ${SECRET}\n`)).toBe(SECRET);
    expect(SecretValue.safeParse('sk-abc def-12345').success).toBe(false);
    expect(SecretValue.safeParse('pendek').success).toBe(false);
    expect(SecretValue.safeParse('x'.repeat(513)).success).toBe(false);
    expect(SecretValue.safeParse('kunci\u0000nol-12345').success).toBe(false);
  });
});

describe('renderer tidak bisa membaca key lewat channel apa pun', () => {
  it('tidak ada channel pembaca rahasia (secrets:get/read/list/export)', () => {
    const secretChannels = CHANNEL_NAMES.filter((n) => n.startsWith('secrets:')).sort();
    expect(secretChannels).toEqual(['secrets:delete', 'secrets:has', 'secrets:set', 'secrets:status', 'secrets:test']);
  });

  it('skema output membuang field tak dikenal, jadi key yang "tersasar" ke hasil tidak ikut terkirim', () => {
    const leaky = { ok: true, key: SECRET, apiKey: SECRET };
    expect(JSON.stringify(channels['secrets:set'].output.parse(leaky))).not.toContain('RAHASIA');
    expect(JSON.stringify(channels['secrets:test'].output.parse({ ok: false, key: SECRET }))).not.toContain('RAHASIA');
    expect(JSON.stringify(channels['secrets:status'].output.parse({ backend: 'os-keychain', key: SECRET }))).not.toContain('RAHASIA');
  });

  it('secrets:has hanya boolean; settings tidak punya tempat untuk key (strict)', () => {
    expect(channels['secrets:has'].output.safeParse(true).success).toBe(true);
    expect(channels['secrets:has'].output.safeParse(SECRET).success).toBe(false);
    expect(channels['settings:set'].input.safeParse({ ai: { apiKey: SECRET } }).success).toBe(false);
  });
});
