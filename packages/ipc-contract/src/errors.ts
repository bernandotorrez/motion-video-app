import { z } from 'zod';

/** Kode error aplikasi (docs/02 §5). `VALIDATION` dan `FORBIDDEN` ditambahkan di T-004. */
export const ErrorCode = z.enum([
  'VALIDATION',
  'FORBIDDEN',
  'NOT_FOUND',
  'AUTH_INVALID',
  'QUOTA_EXCEEDED',
  'RATE_LIMITED',
  'NETWORK_OFFLINE',
  'SPEC_INVALID',
  'RENDER_FAILED',
  'FFMPEG_MISSING',
  'SECRET_STORE_INSECURE',
  'SECRET_STORE_UNAVAILABLE',
  'DISK_FULL',
  'CANCELLED',
  /** Fitur Pro dipakai tanpa lisensi Pro (ADR-008). */
  'PRO_REQUIRED',
  /** Elemen code gagal/macet saat ekspor (spec custom-code-scene §5.3). */
  'CODE_SCENE_TIMEOUT',
  'UNKNOWN',
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

/** Bentuk error yang aman dilewatkan antar proses (objek polos, bisa di-clone). */
export const AppErrorDataSchema = z.object({
  code: ErrorCode,
  /** Kunci i18n untuk pesan ramah pengguna, mis. `error.ipc.validation`. */
  userMessage: z.string(),
  retryable: z.boolean(),
  detail: z.string().optional(),
});
export type AppErrorData = z.infer<typeof AppErrorDataSchema>;

export class AppError extends Error implements AppErrorData {
  readonly code: ErrorCode;
  readonly userMessage: string;
  readonly retryable: boolean;
  readonly detail?: string;

  constructor(code: ErrorCode, userMessage: string, retryable = false, detail?: string) {
    super(`${code}: ${userMessage}`);
    this.name = 'AppError';
    this.code = code;
    this.userMessage = userMessage;
    this.retryable = retryable;
    if (detail !== undefined) this.detail = detail;
  }

  static from(data: AppErrorData): AppError {
    return new AppError(data.code, data.userMessage, data.retryable, data.detail);
  }

  toData(): AppErrorData {
    const base = { code: this.code, userMessage: this.userMessage, retryable: this.retryable };
    return this.detail !== undefined ? { ...base, detail: this.detail } : base;
  }
}

/** Hasil pemanggilan IPC: tidak pernah melempar error lintas proses. */
export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: AppErrorData };

export const ok = <T>(data: T): IpcResult<T> => ({ ok: true, data });
export const fail = (error: AppErrorData): IpcResult<never> => ({ ok: false, error });
