import { z } from 'zod';

/**
 * 跨进程（扩展 ↔ AI 服务）共用的错误码。
 * 新增错误码必须同步：PROJECT_SPEC.md §6.2 / §17.2、扩展侧 errors.ts。
 */
export const API_ERROR_CODES = [
  'E_INVALID_REQUEST',
  'E_TOKEN_INVALID',
  'E_FORBIDDEN_ORIGIN',
  'E_NOT_FOUND',
  'E_PAYLOAD_TOO_LARGE',
  'E_RATE_LIMITED',
  'E_AI_OFFLINE',
  'E_AI_TIMEOUT',
  'E_AI_INVALID_OUTPUT',
  'E_NO_EVIDENCE',
  'E_INTERNAL',
] as const;

export const ApiErrorCodeSchema = z.enum(API_ERROR_CODES);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

export const ApiErrorSchema = z
  .object({
    code: ApiErrorCodeSchema,
    message: z.string().min(1).max(2000),
    retryable: z.boolean(),
    traceId: z.string().min(1).max(64).optional(),
    details: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export type ApiError = z.infer<typeof ApiErrorSchema>;

export const ApiErrorBodySchema = z.object({ error: ApiErrorSchema }).strict();
export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;
