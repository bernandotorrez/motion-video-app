import { AppError } from '@gerak/ipc-contract';
import { describe, expect, it, vi } from 'vitest';
import { executeChannel } from './execute';

const opts = { exposeDetail: true };

describe('executeChannel', () => {
  it('mengembalikan data bila input dan output valid', async () => {
    const result = await executeChannel(
      'app:ping',
      ({ message }) => ({ pong: message, at: 'sekarang', appVersion: '0.0.0' }),
      { message: 'halo' },
      opts,
    );
    expect(result).toEqual({ ok: true, data: { pong: 'halo', at: 'sekarang', appVersion: '0.0.0' } });
  });

  it('input tidak valid → VALIDATION dan handler tidak dipanggil', async () => {
    const handler = vi.fn();
    const result = await executeChannel('app:ping', handler, { message: 123 }, opts);
    expect(handler).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      ok: false,
      error: { code: 'VALIDATION', userMessage: 'error.ipc.validation', retryable: false },
    });
    expect(result.ok === false && result.error.detail).toContain('message');
  });

  it('detail validasi tidak memuat nilai input mentah', async () => {
    const result = await executeChannel('app:ping', vi.fn(), { message: 'x'.repeat(500) }, opts);
    expect(JSON.stringify(result)).not.toContain('xxxxxxxxxx');
  });

  it('AppError dari handler diteruskan apa adanya', async () => {
    const result = await executeChannel(
      'app:ping',
      () => {
        throw new AppError('RATE_LIMITED', 'error.rateLimited', true);
      },
      { message: 'a' },
      opts,
    );
    expect(result).toMatchObject({ ok: false, error: { code: 'RATE_LIMITED', retryable: true } });
  });

  it('error biasa → UNKNOWN; pesan asli hanya muncul bila exposeDetail aktif', async () => {
    const boom = () => {
      throw new Error('rahasia internal');
    };
    const onUnexpectedError = vi.fn();
    const dev = await executeChannel('app:ping', boom, { message: 'a' }, { exposeDetail: true, onUnexpectedError });
    const prod = await executeChannel('app:ping', boom, { message: 'a' }, { exposeDetail: false });
    expect(dev).toMatchObject({ ok: false, error: { code: 'UNKNOWN', detail: 'rahasia internal' } });
    expect(JSON.stringify(prod)).not.toContain('rahasia internal');
    expect(onUnexpectedError).toHaveBeenCalledOnce();
  });

  it('output yang melanggar kontrak → UNKNOWN (bug di handler, bukan data bocor)', async () => {
    const result = await executeChannel(
      'app:ping',
      () => ({ pong: 1 }) as never,
      { message: 'a' },
      opts,
    );
    expect(result).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } });
  });
});
