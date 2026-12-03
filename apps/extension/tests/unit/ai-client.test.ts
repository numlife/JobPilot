import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EvidenceItem } from '@jobpilot/shared';
import { DEFAULT_SETTINGS, type AppSettings } from '@/core/settings/schema';
import { AppError } from '@/core/shared/errors';
import { requestMatches } from '@/infra/ai/client';
import { field } from '../fixtures/fields';

const EVIDENCE: EvidenceItem[] = [
  { evidenceId: 'ev_abcd1234', text: '姓名：张三', kind: 'basic', tags: ['姓名'], charCount: 5 },
];

function settings(overrides: Partial<AppSettings['ai']> = {}): AppSettings {
  return {
    ...DEFAULT_SETTINGS,
    ai: { ...DEFAULT_SETTINGS.ai, enabled: true, ...overrides },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function validBody() {
  return {
    matches: [
      {
        fieldId: 'f_test0000',
        evidenceId: 'ev_abcd1234',
        confidence: 0.91,
        reasonCode: 'EXACT_LABEL',
        alternates: [],
      },
    ],
    unmatched: [],
    model: 'test-model',
    provider: 'fake',
    usage: { promptTokens: 10, completionTokens: 5 },
    degraded: false,
    traceId: 'trace-1',
  };
}

describe('AI 客户端', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('成功时返回校验后的结果', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(validBody()));
    vi.stubGlobal('fetch', fetchMock);

    const result = await requestMatches({
      settings: settings(),
      fields: [field('姓名')],
      evidence: EVIDENCE,
      traceId: 'trace-1',
    });

    expect(result.matches[0]?.confidence).toBeCloseTo(0.91, 2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://127.0.0.1:8765/v1/match/fields');
    expect(JSON.parse(String(init.body)).fields).toHaveLength(1);
  });

  it('结构不合法时整批拒绝', async () => {
    const body = { ...validBody(), extra: true };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(body)));

    await expect(
      requestMatches({
        settings: settings(),
        fields: [field('姓名')],
        evidence: EVIDENCE,
        traceId: 'trace-2',
      }),
    ).rejects.toMatchObject({ code: 'E_AI_INVALID_OUTPUT' });
  });

  it('未知 evidenceId 被拒绝', async () => {
    const body = validBody();
    body.matches[0]!.evidenceId = 'ev_hacked';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(body)));

    await expect(
      requestMatches({
        settings: settings(),
        fields: [field('姓名')],
        evidence: EVIDENCE,
        traceId: 'trace-3',
      }),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('503 时重试一次', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: { code: 'E_AI_OFFLINE' } }, 503))
      .mockResolvedValueOnce(jsonResponse(validBody()));
    vi.stubGlobal('fetch', fetchMock);

    const result = await requestMatches({
      settings: settings(),
      fields: [field('姓名')],
      evidence: EVIDENCE,
      traceId: 'trace-4',
    });

    expect(result.matches).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('连续 503 抛出 E_AI_OFFLINE', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ error: { code: 'E_AI_OFFLINE' } }, 503));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      requestMatches({
        settings: settings(),
        fields: [field('姓名')],
        evidence: EVIDENCE,
        traceId: 'trace-5',
      }),
    ).rejects.toMatchObject({ code: 'E_AI_OFFLINE' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('超时映射为 E_AI_TIMEOUT 且不重试', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new DOMException('aborted', 'AbortError'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      requestMatches({
        settings: settings(),
        fields: [field('姓名')],
        evidence: EVIDENCE,
        traceId: 'trace-6',
      }),
    ).rejects.toMatchObject({ code: 'E_AI_TIMEOUT' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('网络错误抛出 E_AI_OFFLINE', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      requestMatches({
        settings: settings(),
        fields: [field('姓名')],
        evidence: EVIDENCE,
        traceId: 'trace-7',
      }),
    ).rejects.toMatchObject({ code: 'E_AI_OFFLINE' });
  });
});
