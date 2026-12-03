import { ScanResultSchema, type ScanResult } from '@jobpilot/shared';
import { browser } from 'wxt/browser';
import { AppError, isAppErrorCode } from '@/core/shared/errors';
import {
  createEnvelope,
  EnvelopeResponseSchema,
  ScanReportSchema,
  type ScanReport,
} from '@/infra/messaging/protocol';

const SCANNER_FILE = '/scanner.js' as const;
const LAST_SCAN_KEY = 'jobpilot.lastScan.v1';

async function activeTabId(): Promise<number> {
  const tabs = await browser.tabs.query({ active: true, currentWindow: true });
  const tabId = tabs[0]?.id;
  if (tabId === undefined) {
    throw new AppError('E_NO_ACTIVE_TAB', '没有可用的标签页');
  }
  return tabId;
}

function parseContentResponse(raw: unknown): ScanResult {
  const response = EnvelopeResponseSchema.safeParse(raw);
  if (!response.success) {
    throw new AppError('E_PROTOCOL_INVALID', '扫描器返回格式异常');
  }
  if (!response.data.ok) {
    const { code, message, retryable, details } = response.data.error;
    throw new AppError(isAppErrorCode(code) ? code : 'E_SCAN_FAILED', message, {
      retryable,
      ...(details === undefined ? {} : { details }),
    });
  }
  const parsed = ScanResultSchema.safeParse(response.data.data);
  if (!parsed.success) {
    throw new AppError('E_PROTOCOL_INVALID', '扫描结果不符合契约');
  }
  return parsed.data;
}

export class ScanService {
  async scan(tabId?: number): Promise<ScanReport> {
    const targetId = tabId ?? (await activeTabId());
    const tab = await browser.tabs.get(targetId);
    const url = tab.url ?? '';

    if (!/^https?:\/\//i.test(url)) {
      throw new AppError('E_NO_ACTIVE_TAB', '仅支持扫描 http/https 网页');
    }

    const result = await this.requestScan(targetId);
    let host = '';
    try {
      host = new URL(url).host;
    } catch {
      host = '';
    }

    const report: ScanReport = {
      scannedAt: Date.now(),
      tabId: targetId,
      page: {
        url: url.slice(0, 2000),
        title: (tab.title ?? '').slice(0, 500),
        host: host.slice(0, 200),
      },
      fields: result.fields,
      summary: result.summary,
    };

    await browser.storage.session.set({ [LAST_SCAN_KEY]: report });
    return report;
  }

  async last(): Promise<ScanReport | null> {
    const stored: Record<string, unknown> = await browser.storage.session.get(LAST_SCAN_KEY);
    const parsed = ScanReportSchema.safeParse(stored[LAST_SCAN_KEY]);
    return parsed.success ? parsed.data : null;
  }

  private async requestScan(tabId: number): Promise<ScanResult> {
    const envelope = createEnvelope('content.scan', {});

    try {
      const raw: unknown = await browser.tabs.sendMessage(tabId, envelope);
      return parseContentResponse(raw);
    } catch {
      await this.injectScanner(tabId);
      const raw: unknown = await browser.tabs.sendMessage(tabId, envelope);
      return parseContentResponse(raw);
    }
  }

  private async injectScanner(tabId: number): Promise<void> {
    try {
      await browser.scripting.executeScript({
        target: { tabId },
        files: [SCANNER_FILE],
      });
    } catch (error) {
      throw new AppError('E_INJECTION_FAILED', '当前页面不允许扩展运行扫描器', { cause: error });
    }
  }
}
