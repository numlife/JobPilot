/** 扩展内部错误码。跨进程（AI 服务）错误码见 @jobpilot/shared。 */
export const APP_ERROR_CODES = [
  'E_INVALID_REQUEST',
  'E_PROTOCOL_INVALID',
  'E_PROTOCOL_VERSION_MISMATCH',
  'E_PROTOCOL_UNKNOWN_TYPE',
  'E_TIMEOUT',
  'E_NO_ACTIVE_TAB',
  'E_INJECTION_FAILED',
  'E_SCAN_FAILED',
  'E_PERMISSION_DENIED',
  'E_STATE_INVALID',
  'E_SETTINGS_INVALID',
  'E_CRYPTO_LOCKED',
  'E_CRYPTO_BAD_PASSPHRASE',
  'E_CRYPTO_NOT_INITIALIZED',
  'E_CRYPTO_ALREADY_INITIALIZED',
  'E_CRYPTO_TAMPERED',
  'E_PROFILE_NOT_FOUND',
  'E_DATA_CORRUPT',
  'E_IMPORT_INVALID',
  'E_AI_OFFLINE',
  'E_AI_TIMEOUT',
  'E_AI_INVALID_OUTPUT',
  'E_NO_EVIDENCE',
  'E_FILL_FAILED',
  'E_FILL_TIMEOUT',
  'E_FILL_NO_ACTIONS',
  'E_PAGE_CHANGED',
  'E_UNDO_EXPIRED',
  'E_FILL_NOT_FOUND',
  'E_MATCH_NOT_FOUND',
  'E_INTERNAL',
] as const;

export type AppErrorCode = (typeof APP_ERROR_CODES)[number];

const CODE_SET: ReadonlySet<string> = new Set(APP_ERROR_CODES);

export function isAppErrorCode(value: string): value is AppErrorCode {
  return CODE_SET.has(value);
}

export interface AppErrorPayload {
  code: string;
  message: string;
  retryable: boolean;
  details?: Record<string, unknown> | undefined;
}

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly retryable: boolean;
  readonly details: Record<string, unknown> | undefined;

  constructor(
    code: AppErrorCode,
    message: string,
    options: { retryable?: boolean; details?: Record<string, unknown>; cause?: unknown } = {},
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'AppError';
    this.code = code;
    this.retryable = options.retryable ?? false;
    this.details = options.details;
  }

  toPayload(): AppErrorPayload {
    if (this.details === undefined) {
      return { code: this.code, message: this.message, retryable: this.retryable };
    }
    return {
      code: this.code,
      message: this.message,
      retryable: this.retryable,
      details: this.details,
    };
  }

  static fromUnknown(error: unknown): AppError {
    if (error instanceof AppError) {
      return error;
    }
    if (error instanceof Error) {
      return new AppError('E_INTERNAL', error.message, { cause: error });
    }
    return new AppError('E_INTERNAL', '发生未知错误');
  }
}
