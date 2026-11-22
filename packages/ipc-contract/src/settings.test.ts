import { describe, expect, it } from 'vitest';
import { channels } from './channels';
import { AIProfile, isAllowedBaseUrl, mergeSettings, migrateSettings, Settings, SettingsPatch, SETTINGS_VERSION } from './settings';

describe('isAllowedBaseUrl', () => {
  it.each([
    ['https://openrouter.ai/api/v1', true],
    ['https://ai.sumopod.com/v1', true],
    ['http://localhost:1234/v1', true],
    ['http://127.0.0.1:11434/v1', true],
    ['http://[::1]:8080/v1', true],
    ['http://openrouter.ai/api/v1', false], // http ke host publik membocorkan key
    ['http://localhost.evil.com/v1', false],
    ['http://127.0.0.1.evil.com', false],
    ['https://user:pass@openrouter.ai/v1', false],
    ['file:///etc/passwd', false],
    ['ftp://host/x', false],
    ['javascript:alert(1)', false],
    ['openrouter.ai/api', false],
    ['', false],
  ])('%s → %s', (url, ok) => {
    expect(isAllowedBaseUrl(url)).toBe(ok);
  });
});

describe('AIProfile', () => {
  const base = { id: 'p1', name: 'P', protocol: 'openai-chat', baseUrl: 'https://x.ai/v1', models: { plan: 'a', scene: 'a', edit: 'a', light: 'a' } };
  it('hanya mengizinkan header tambahan dari allowlist', () => {
    expect(AIProfile.safeParse({ ...base, extraHeaders: { 'HTTP-Referer': 'https://app', 'X-Title': 'Gerak' } }).success).toBe(true);
    expect(AIProfile.safeParse({ ...base, extraHeaders: { Authorization: 'Bearer x' } }).success).toBe(false);
    expect(AIProfile.safeParse({ ...base, extraHeaders: { Cookie: 'a=b' } }).success).toBe(false);
  });

  it('tidak menerima kolom apiKey (key tidak boleh berada di settings)', () => {
    expect(AIProfile.safeParse({ ...base, apiKey: 'sk-abc' }).success).toBe(false);
  });

  it('id profil: huruf kecil/angka/-', () => {
    expect(AIProfile.safeParse({ ...base, id: 'Profil Saya' }).success).toBe(false);
    expect(AIProfile.safeParse({ ...base, id: '../x' }).success).toBe(false);
  });
});

describe('Settings', () => {
  it('objek kosong menghasilkan default lengkap', () => {
    const s = Settings.parse({});
    expect(s).toMatchObject({ version: SETTINGS_VERSION, locale: 'id', telemetry: { enabled: false }, ai: { provider: 'anthropic', maxParallel: 3, profiles: [] } });
  });

  it('batas rentang mengikuti docs/02 §6.3', () => {
    expect(Settings.safeParse({ appearance: { uiScale: 0.89 } }).success).toBe(false);
    expect(Settings.safeParse({ appearance: { uiScale: 1.5 } }).success).toBe(true);
    expect(Settings.safeParse({ tts: { speed: 1.31 } }).success).toBe(false);
    expect(Settings.safeParse({ render: { workers: 9 } }).success).toBe(false);
    expect(Settings.safeParse({ ai: { maxParallel: 0 } }).success).toBe(false);
  });

  it('id profil harus unik', () => {
    const p = { id: 'a', name: 'A', protocol: 'openai-chat', baseUrl: 'https://x.ai/v1', models: { plan: 'm', scene: 'm', edit: 'm', light: 'm' } };
    expect(Settings.safeParse({ ai: { profiles: [p, p] } }).success).toBe(false);
  });
});

describe('SettingsPatch & mergeSettings', () => {
  it('menolak version dan kunci tak dikenal', () => {
    expect(SettingsPatch.safeParse({ version: 2 }).success).toBe(false);
    expect(SettingsPatch.safeParse({ telemetry: { enabled: true } }).success).toBe(false);
    expect(SettingsPatch.safeParse({ appearance: { warna: 'merah' } }).success).toBe(false);
  });

  it('gabungan rekursif, undefined diabaikan, array diganti', () => {
    const cur = Settings.parse({ ai: { models: { plan: 'a', scene: 'b' } }, appearance: { theme: 'dark' } });
    const merged = mergeSettings(cur, { ai: { models: { scene: 'c' } }, appearance: { theme: undefined, uiScale: 1.2 } }) as typeof cur;
    expect(merged.ai.models).toEqual({ plan: 'a', scene: 'c' });
    expect(merged.appearance).toEqual({ theme: 'dark', reducedMotion: 'system', uiScale: 1.2 });
    expect(cur.ai.models.scene).toBe('b'); // masukan tidak dimutasi
  });
});

describe('migrateSettings', () => {
  it('versi 0/tanpa versi → terbaru; versi sama dibiarkan', () => {
    expect(migrateSettings({ locale: 'en' })).toEqual({ ok: true, value: { locale: 'en', version: SETTINGS_VERSION } });
    expect(migrateSettings({ version: SETTINGS_VERSION, locale: 'en' })).toEqual({ ok: true, value: { version: SETTINGS_VERSION, locale: 'en' } });
  });

  it('menolak non-objek, versi lebih baru, dan versi tidak valid', () => {
    expect(migrateSettings(null)).toEqual({ ok: false, reason: 'not-object' });
    expect(migrateSettings([])).toEqual({ ok: false, reason: 'not-object' });
    expect(migrateSettings({ version: SETTINGS_VERSION + 1 })).toEqual({ ok: false, reason: 'too-new' });
    expect(migrateSettings({ version: -1 })).toEqual({ ok: false, reason: 'bad-version' });
    expect(migrateSettings({ version: '1' })).toEqual({ ok: false, reason: 'bad-version' });
  });

  it('merantai beberapa langkah berurutan', () => {
    const steps = { 1: (r: Record<string, unknown>) => ({ ...r, version: 2, a: 1 }), 2: (r: Record<string, unknown>) => ({ ...r, version: 3, b: 2 }) };
    expect(migrateSettings({ version: 1 }, steps, 3)).toEqual({ ok: true, value: { version: 3, a: 1, b: 2 } });
    expect(migrateSettings({ version: 0 }, steps, 3)).toEqual({ ok: false, reason: 'bad-version' }); // langkah hilang
  });
});

describe('channel settings', () => {
  it('settings:get tanpa input, settings:set memvalidasi patch', () => {
    expect(channels['settings:get'].input.safeParse(undefined).success).toBe(true);
    expect(channels['settings:set'].input.safeParse({ locale: 'xx' }).success).toBe(false);
    expect(channels['settings:set'].input.safeParse({ locale: 'en' }).success).toBe(true);
  });
});

describe('SettingsPatch: patch parsial tidak mengisi kolom lain dengan nilai bawaan', () => {
  it('hanya kolom yang dikirim yang ada di hasil parse', () => {
    expect(SettingsPatch.parse({ appearance: { uiScale: 1.2 } })).toEqual({ appearance: { uiScale: 1.2 } });
    expect(SettingsPatch.parse({ appearance: { theme: 'dark' } })).toEqual({ appearance: { theme: 'dark' } });
    expect(SettingsPatch.parse({ render: { workers: 3 } })).toEqual({ render: { workers: 3 } });
    expect(SettingsPatch.parse({ tts: { speed: 1.1 } })).toEqual({ tts: { speed: 1.1 } });
    expect(SettingsPatch.parse({ ai: { maxParallel: 5 } })).toEqual({ ai: { maxParallel: 5 } });
    expect(SettingsPatch.parse({ onboardingCompleted: true })).toEqual({ onboardingCompleted: true });
  });
  it('batas nilai tetap ditegakkan dan kolom asing ditolak', () => {
    expect(SettingsPatch.safeParse({ appearance: { uiScale: 3 } }).success).toBe(false);
    expect(SettingsPatch.safeParse({ appearance: { theme: 'neon' } }).success).toBe(false);
    expect(SettingsPatch.safeParse({ render: { workers: 0 } }).success).toBe(false);
    expect(SettingsPatch.safeParse({ appearance: { lain: 1 } }).success).toBe(false);
  });
});
