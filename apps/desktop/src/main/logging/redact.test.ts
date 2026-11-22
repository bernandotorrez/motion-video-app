import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { redactDeep, redactText } from './redact';
import { rotateLogFiles } from './rotate';

describe('redactText', () => {
  it('menyamarkan key Anthropic, OpenRouter, Google, dan gaya OpenAI (AC T-010)', () => {
    expect(redactText('gagal dengan sk-ant-abc123xyz di header')).toBe('gagal dengan [REDACTED] di header');
    expect(redactText('key sk-ant-api03-AbC_dEf-123456')).not.toContain('AbC_dEf');
    expect(redactText('sk-or-v1-abcdef1234567890')).toBe('[REDACTED]');
    expect(redactText('AIzaSyA1b2C3d4E5f6G7h8I9j0K1l2M3n4')).toBe('[REDACTED]');
    expect(redactText('sk-proj1234567890abcdefgh')).toBe('[REDACTED]');
  });

  it('menyamarkan header Authorization/x-api-key dan token Bearer', () => {
    expect(redactText('Authorization: Bearer abcdef123456')).not.toContain('abcdef123456');
    expect(redactText('x-api-key: rahasia-banget')).toBe('x-api-key: [REDACTED]');
    expect(redactText('{"apiKey":"rahasia123"}')).not.toContain('rahasia123');
    expect(redactText('Bearer eyJhbGciOi.payload.sig')).toBe('Bearer [REDACTED]');
  });

  it('teks biasa tidak berubah', () => {
    const s = 'Menghubungi Claude… model sonnet, 6 adegan, 30 detik';
    expect(redactText(s)).toBe(s);
  });
});

describe('redactDeep', () => {
  it('menghapus nilai properti sensitif (prompt, narasi, key) tanpa menyentuh yang lain', () => {
    const out = redactDeep({
      provider: 'anthropic',
      apiKey: 'sk-ant-abc123xyz',
      prompt: 'Video tentang sejarah rahasia perusahaan saya',
      nested: { narration: 'teks narasi pengguna', durasi: 30, headers: { Authorization: 'Bearer abc' } },
    });
    expect(out).toEqual({
      provider: 'anthropic',
      apiKey: '[REDACTED]',
      prompt: '[REDACTED]',
      nested: { narration: '[REDACTED]', durasi: 30, headers: { Authorization: '[REDACTED]' } },
    });
  });

  it('menyamarkan rahasia di dalam string pada array dan Error', () => {
    const err = new Error('401 untuk sk-ant-abc123xyz');
    const out = redactDeep(['ok', 'sk-ant-abc123xyz', err]) as unknown[];
    expect(out[1]).toBe('[REDACTED]');
    expect(JSON.stringify(out[2])).not.toContain('abc123xyz');
  });

  it('aman terhadap objek sirkular, objek sangat dalam, dan data biner', () => {
    const loop: Record<string, unknown> = { a: 1 };
    loop['self'] = loop;
    expect(redactDeep(loop)).toEqual({ a: 1, self: '[sirkular]' });
    expect(redactDeep(new Uint8Array(10))).toBe('[biner 10 byte]');
    let deep: Record<string, unknown> = { v: 'x' };
    for (let i = 0; i < 20; i++) deep = { n: deep };
    expect(JSON.stringify(redactDeep(deep))).toContain('[terpotong]');
  });
});

describe('rotateLogFiles', () => {
  it('menyimpan paling banyak 5 berkas bernomor dan membuang yang tertua', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gerak-log-'));
    const file = join(dir, 'main.log');
    for (let i = 1; i <= 8; i++) {
      writeFileSync(file, `isi-${i}`);
      rotateLogFiles(file, 5);
    }
    expect(readdirSync(dir).sort()).toEqual(['main.1.log', 'main.2.log', 'main.3.log', 'main.4.log', 'main.5.log']);
    expect(readFileSync(join(dir, 'main.1.log'), 'utf8')).toBe('isi-8'); // terbaru
    expect(readFileSync(join(dir, 'main.5.log'), 'utf8')).toBe('isi-4'); // isi-1..3 sudah dibuang
  });
});
