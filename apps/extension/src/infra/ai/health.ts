import { normalizeBaseUrl } from '@/core/settings/schema';
import type { AiHealthResult } from '@/infra/messaging/protocol';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(source: Record<string, unknown>, key: string): string | null {
  const value = source[key];
  return typeof value === 'string' ? value : null;
}

/**
 * 只读探测本地 AI 服务；不发送任何用户资料。
 * 超时上限 3s，避免拖慢 popup。
 */
export async function checkAiHealth(baseUrl: string, timeoutMs: number): Promise<AiHealthResult> {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(timeoutMs, 3000));

  try {
    const response = await fetch(`${normalizeBaseUrl(baseUrl)}/health`, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }

    return {
      reachable: response.ok,
      latencyMs: Date.now() - startedAt,
      status: response.status,
      version: isRecord(body) ? readString(body, 'version') : null,
      model: isRecord(body) ? readString(body, 'model') : null,
      error: response.ok ? null : `HTTP ${response.status}`,
    };
  } catch (error) {
    const isAbort = error instanceof DOMException && error.name === 'AbortError';
    return {
      reachable: false,
      latencyMs: Date.now() - startedAt,
      status: null,
      version: null,
      model: null,
      error: isAbort ? '连接超时' : '无法连接本地 AI 服务',
    };
  } finally {
    clearTimeout(timer);
  }
}
