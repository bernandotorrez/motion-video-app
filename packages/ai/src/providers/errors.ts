/**
 * Kode error AI. Paket ini tidak boleh mengimpor `ipc-contract`; main memetakannya ke `AppError` (T-049).
 */
export type AIErrorCode =
  | 'AUTH_INVALID'
  | 'QUOTA_EXCEEDED'
  | 'RATE_LIMITED'
  | 'NETWORK_OFFLINE'
  | 'PROVIDER_UNAVAILABLE'
  | 'BAD_REQUEST'
  | 'REFUSAL'
  | 'OUTPUT_TRUNCATED'
  | 'INVALID_OUTPUT'
  | 'CANCELLED'
  | 'UNKNOWN';

export class AIError extends Error {
  constructor(
    readonly code: AIErrorCode,
    message: string,
    readonly options: { retryable?: boolean; status?: number; retryAfterMs?: number } = {},
  ) {
    super(message);
    this.name = 'AIError';
  }
  get retryable(): boolean {
    return this.options.retryable ?? false;
  }
  get status(): number | undefined {
    return this.options.status;
  }
  /** Saran jeda dari penyedia (header retry-after). */
  get retryAfterMs(): number | undefined {
    return this.options.retryAfterMs;
  }
}

/** Kunci i18n pesan ramah untuk tiap kode. */
export const AI_ERROR_MESSAGE_KEY: Record<AIErrorCode, string> = {
  AUTH_INVALID: 'error.ai.authInvalid',
  QUOTA_EXCEEDED: 'error.ai.quotaExceeded',
  RATE_LIMITED: 'error.ai.rateLimited',
  NETWORK_OFFLINE: 'error.ai.networkOffline',
  PROVIDER_UNAVAILABLE: 'error.ai.providerUnavailable',
  BAD_REQUEST: 'error.ai.badRequest',
  REFUSAL: 'error.ai.refusal',
  OUTPUT_TRUNCATED: 'error.ai.outputTruncated',
  INVALID_OUTPUT: 'error.ai.invalidOutput',
  CANCELLED: 'error.ai.cancelled',
  UNKNOWN: 'error.ai.unknown',
};
