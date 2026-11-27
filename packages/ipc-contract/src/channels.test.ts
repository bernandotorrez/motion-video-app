import { describe, expect, expectTypeOf, it } from 'vitest';
import { channels, type ChannelInput, type ChannelOutput } from './channels';
import { events } from './events';
import { CHANNEL_NAMES, EVENT_NAMES } from './names';
import { AppError } from './errors';

describe('daftar nama', () => {
  it('CHANNEL_NAMES dan EVENT_NAMES sama dengan channels dan events', () => {
    expect([...CHANNEL_NAMES].sort()).toEqual(Object.keys(channels).sort());
    expect([...EVENT_NAMES].sort()).toEqual(Object.keys(events).sort());
  });
});

describe('app:ping', () => {
  it('menerima pesan valid dan menolak yang kosong atau terlalu panjang', () => {
    const { input } = channels['app:ping'];
    expect(input.safeParse({ message: 'halo' }).success).toBe(true);
    expect(input.safeParse({ message: '' }).success).toBe(false);
    expect(input.safeParse({ message: 'x'.repeat(201) }).success).toBe(false);
    expect(input.safeParse({}).success).toBe(false);
  });

  it('tipe input/output ter-infer tanpa cast', () => {
    expectTypeOf<ChannelInput<'app:ping'>>().toEqualTypeOf<{ message: string }>();
    expectTypeOf<ChannelOutput<'app:ping'>>().toEqualTypeOf<{
      pong: string;
      at: string;
      appVersion: string;
    }>();
  });
});

describe('AppError', () => {
  it('bolak-balik ke data polos tanpa kehilangan field', () => {
    const err = new AppError('RATE_LIMITED', 'error.rateLimited', true, 'coba lagi');
    expect(AppError.from(err.toData())).toMatchObject({
      code: 'RATE_LIMITED',
      userMessage: 'error.rateLimited',
      retryable: true,
      detail: 'coba lagi',
    });
    expect('detail' in new AppError('UNKNOWN', 'error.unknown').toData()).toBe(false);
  });
});

describe('claudeCode:*', () => {
  it('installSkill menerima overwrite opsional dan menolak kolom asing (jalur tak boleh dari renderer)', () => {
    const { input } = channels['claudeCode:installSkill'];
    expect(input.safeParse({}).success).toBe(true);
    expect(input.safeParse({ overwrite: true }).success).toBe(true);
    expect(input.safeParse({ overwrite: 'ya' }).success).toBe(false);
    expect(input.safeParse({ path: '/etc/passwd' }).success).toBe(false);
  });
  it('status memuat state, versi, jalur tujuan dan perintah (boleh null)', () => {
    const { output } = channels['claudeCode:status'];
    expect(output.safeParse({ state: 'missing', bundledVersion: 1, targetPath: '/h/.claude/skills/gerak/SKILL.md', command: null }).success).toBe(true);
    expect(output.safeParse({ state: 'rusak', bundledVersion: 1, targetPath: 'x', command: 'c' }).success).toBe(false);
  });
});
