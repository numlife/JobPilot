import {
  GenerateRequestSchema,
  GenerateResponseSchema,
  MatchResponseSchema,
  type EvidenceItem,
  type FieldDescriptor,
  type GenerateRequest,
  type GenerateResponse,
  type MatchResponse,
} from '@jobpilot/shared';
import { AppError, isAppErrorCode } from '@/core/shared/errors';
import type { AppSettings } from '@/core/settings/schema';
import { normalizeBaseUrl } from '@/core/settings/schema';

const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);
const MAX_FIELDS = 200;
const MAX_EVIDENCE = 40;

interface ErrorBody {
  error?: { code?: string; message?: string; retryable?: boolean };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toAppError(status: number | null, body: unknown, fallback: string): AppError {
  const parsed = (body ?? {}) as ErrorBody;
  const code = typeof parsed.error?.code === 'string' ? parsed.error.code : '';
  const message = parsed.error?.message ?? fallback;
  if (isAppErrorCode(code)) {
    return new AppError(code, message, { retryable: parsed.error?.retryable === true });
  }
  if (status !== null && RETRYABLE_STATUS.has(status)) {
    return new AppError('E_AI_OFFLINE', message, { retryable: true });
  }
  return new AppError('E_AI_OFFLINE', message, { retryable: false });
}

async function postJson(
  url: string,
  body: unknown,
  timeoutMs: number,
  traceId: string,
  token?: string,
): Promise<unknown> {
  let lastError: AppError | null = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Trace-Id': traceId,
          ...(token === undefined || token === '' ? {} : { 'X-JobPilot-Token': token }),
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (response.ok) {
        return payload;
      }

      lastError = toAppError(response.status, payload, `AI 服务返回 ${response.status}`);
      if (!RETRYABLE_STATUS.has(response.status) || attempt === 1) {
        throw lastError;
      }
    } catch (error) {
      if (error instanceof AppError) {
        if (attempt === 1 || !error.retryable) {
          throw error;
        }
      } else {
        const isAbort = error instanceof DOMException && error.name === 'AbortError';
        const appError = isAbort
          ? new AppError('E_AI_TIMEOUT', '本地 AI 服务响应超时', { retryable: false })
          : new AppError('E_AI_OFFLINE', '无法连接本地 AI 服务', { retryable: true });
        if (attempt === 1 || isAbort) {
          throw appError;
        }
        lastError = appError;
      }
    } finally {
      clearTimeout(timer);
    }

    await sleep(300 + Math.floor(Math.random() * 200));
  }

  throw lastError ?? new AppError('E_AI_OFFLINE', '本地 AI 服务不可用');
}

export interface RequestMatchesInput {
  settings: AppSettings;
  fields: FieldDescriptor[];
  evidence: EvidenceItem[];
  traceId: string;
  token?: string;
}

/**
 * 调用本地 AI 服务做 Tier3 匹配。
 * 返回结果经过 Zod 严格校验与 fieldId/evidenceId 白名单比对；任一项不合法即整批拒绝。
 */
export async function requestMatches(input: RequestMatchesInput): Promise<{
  matches: MatchResponse['matches'];
  unmatched: MatchResponse['unmatched'];
  degraded: boolean;
  model: string;
}> {
  const fields = input.fields.slice(0, MAX_FIELDS);
  const evidence = input.evidence.slice(0, MAX_EVIDENCE);
  const request = {
    locale: 'zh-CN' as const,
    mode: 'form' as const,
    fields,
    evidence,
    options: { maxSuggestionsPerField: 2, allowCompose: false },
  };

  const raw = await postJson(
    `${normalizeBaseUrl(input.settings.ai.baseUrl)}/v1/match/fields`,
    request,
    input.settings.ai.timeoutMs,
    input.traceId,
    input.token,
  );

  const parsed = MatchResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError('E_AI_INVALID_OUTPUT', 'AI 返回结构不符合契约', {
      details: { issue: parsed.error.issues[0]?.path.join('.') ?? 'unknown' },
    });
  }

  const fieldIds = new Set(fields.map((field) => field.fieldId));
  const evidenceIds = new Set(evidence.map((item) => item.evidenceId));
  for (const match of parsed.data.matches) {
    if (!fieldIds.has(match.fieldId)) {
      throw new AppError('E_AI_INVALID_OUTPUT', 'AI 返回了未知字段');
    }
    if (match.evidenceId !== null && !evidenceIds.has(match.evidenceId)) {
      throw new AppError('E_AI_INVALID_OUTPUT', 'AI 返回了未知证据');
    }
    if (match.alternates.some((alt) => !evidenceIds.has(alt.evidenceId))) {
      throw new AppError('E_AI_INVALID_OUTPUT', 'AI 返回了未知候选证据');
    }
  }

  return {
    matches: parsed.data.matches,
    unmatched: parsed.data.unmatched,
    degraded: parsed.data.degraded,
    model: parsed.data.model,
  };
}

export interface RequestGenerationInput {
  settings: AppSettings;
  task: GenerateRequest['task'];
  question: string;
  maxChars: number;
  tone: GenerateRequest['constraints']['tone'];
  evidence: EvidenceItem[];
  traceId: string;
  token?: string;
}

/** 调用本地 AI 生成内容；输出必须通过严格契约与证据白名单。 */
export async function requestGeneration(input: RequestGenerationInput): Promise<GenerateResponse> {
  const request = {
    task: input.task,
    question: input.question,
    constraints: {
      maxChars: input.maxChars,
      language: 'zh-CN' as const,
      tone: input.tone,
    },
    evidence: input.evidence.slice(0, 12),
    profileMeta: { degree: null, major: null },
  };

  const validated = GenerateRequestSchema.safeParse(request);
  if (!validated.success) {
    throw new AppError('E_INVALID_REQUEST', '生成请求不合法', {
      details: { issue: validated.error.issues[0]?.path.join('.') ?? 'unknown' },
    });
  }

  const raw = await postJson(
    `${normalizeBaseUrl(input.settings.ai.baseUrl)}/v1/generate/text`,
    validated.data,
    input.settings.ai.timeoutMs,
    input.traceId,
    input.token,
  );

  const parsed = GenerateResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError('E_AI_INVALID_OUTPUT', 'AI 生成结果不符合契约');
  }

  const allowed = new Set(request.evidence.map((item) => item.evidenceId));
  if (parsed.data.usedEvidenceIds.some((id) => !allowed.has(id))) {
    throw new AppError('E_AI_INVALID_OUTPUT', 'AI 引用了未知证据');
  }

  return parsed.data;
}
