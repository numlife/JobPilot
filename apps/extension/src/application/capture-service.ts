import { browser } from 'wxt/browser';
import {
  CapturePreviewSchema,
  CaptureResultSchema,
  suggestCaptureConcept,
  type CapturePreview,
} from '@/core/profile/capture';
import { AppError } from '@/core/shared/errors';
import { createEnvelope, EnvelopeResponseSchema } from '@/infra/messaging/protocol';
import type { SecurityService } from './security-service';

/** 采集值只返回当前预览，不写 session/local；保存经 ProfileService 加密。 */
export class CaptureService {
  constructor(private readonly security: Pick<SecurityService, 'status'>) {}

  async scan(tabId?: number): Promise<CapturePreview> {
    const status = await this.security.status();
    if (!status.unlocked)
      throw new AppError('E_CRYPTO_LOCKED', '请先创建或解锁资料库，再采集网页简历');
    const targetId =
      tabId ?? (await browser.tabs.query({ active: true, currentWindow: true }))[0]?.id;
    if (targetId === undefined)
      throw new AppError('E_NO_ACTIVE_TAB', '请从已填写简历的网页打开插件');
    const tab = await browser.tabs.get(targetId);
    if (!/^https?:\/\//i.test(tab.url ?? '')) {
      throw new AppError('E_NO_ACTIVE_TAB', '请在已填写简历的 http/https 网页上点击插件的采集入口');
    }
    try {
      await browser.scripting.executeScript({
        target: { tabId: targetId },
        files: ['/scanner.js'],
      });
    } catch {
      throw new AppError('E_INJECTION_FAILED', '无法读取此网页，请回到简历网页重新点击插件入口');
    }
    const envelope = createEnvelope('content.capture', {});
    const raw: unknown = await this.withTimeout(browser.tabs.sendMessage(targetId, envelope));
    const response = EnvelopeResponseSchema.safeParse(raw);
    if (!response.success || response.data.id !== envelope.id || !response.data.ok) {
      throw new AppError('E_SCAN_FAILED', '采集失败，请回到简历网页重试');
    }
    const result = CaptureResultSchema.safeParse(response.data.data);
    if (!result.success) throw new AppError('E_PROTOCOL_INVALID', '采集结果格式不正确，请重新采集');
    return CapturePreviewSchema.parse({
      fields: result.data.entries.map(({ field, value }) => ({
        id: crypto.randomUUID(),
        label: field.label,
        section: field.section,
        value,
        concept: suggestCaptureConcept(field),
      })),
      summary: result.data.summary,
      omitted: result.data.omitted,
    });
  }

  private async withTimeout(task: Promise<unknown>): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new AppError('E_TIMEOUT', '采集超时，请稍后重试')),
        10_000,
      );
      task.then(
        (result) => {
          clearTimeout(timer);
          resolve(result);
        },
        () => {
          clearTimeout(timer);
          reject(new AppError('E_SCAN_FAILED', '网页已关闭或无法读取，请重新打开采集入口'));
        },
      );
    });
  }
}
