import { browser } from 'wxt/browser';
import { AppError, isAppErrorCode, type AppErrorPayload } from '@/core/shared/errors';
import {
  EnvelopeResponseSchema,
  PROTOCOL_VERSION,
  type Envelope,
  type MessageType,
} from './protocol';

const DEFAULT_TIMEOUT_MS = 8000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new AppError('E_TIMEOUT', '请求超时，请重试', { retryable: true }));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function toAppError(payload: AppErrorPayload): AppError {
  const code = isAppErrorCode(payload.code) ? payload.code : 'E_INTERNAL';
  if (payload.details === undefined) {
    return new AppError(code, payload.message, { retryable: payload.retryable });
  }
  return new AppError(code, payload.message, {
    retryable: payload.retryable,
    details: payload.details,
  });
}

/**
 * UI → Background 的唯一入口。
 * 统一处理：信封构造、超时、响应结构校验、错误还原。
 */
export async function sendMessage<T>(
  type: MessageType,
  payload: unknown,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  const envelope: Envelope = {
    protocolVersion: PROTOCOL_VERSION,
    id: crypto.randomUUID(),
    type,
    sentAt: Date.now(),
    payload,
  };

  let raw: unknown;
  try {
    const request: Promise<unknown> = Promise.resolve(browser.runtime.sendMessage(envelope));
    raw = await withTimeout(request, timeoutMs);
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    if (error instanceof Error && error.message.includes('Receiving end does not exist')) {
      throw new AppError('E_INTERNAL', '后台服务未就绪，请稍后重试');
    }
    throw AppError.fromUnknown(error);
  }

  const parsed = EnvelopeResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError('E_PROTOCOL_INVALID', '扩展内部响应格式异常');
  }
  if (parsed.data.id !== envelope.id) {
    throw new AppError('E_PROTOCOL_INVALID', '响应 ID 与请求不匹配');
  }
  if (!parsed.data.ok) {
    throw toAppError(parsed.data.error);
  }
  // SAFETY: 调用方必须用对应 Zod schema 校验返回数据；此处只保证信封结构合法。
  return parsed.data.data as T;
}
