import type { AppError } from './errors';

/**
 * 领域层统一返回 Result，而不是抛出业务异常。
 * 只有基础设施层的意外错误才允许 throw，并由边界转换为 AppError。
 */
export type Result<T, E = AppError> = { ok: true; value: T } | { ok: false; error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E extends AppError>(error: E): Result<never, E> {
  return { ok: false, error };
}
