import { browser } from 'wxt/browser';
import { AppError } from '@/core/shared/errors';
import { EnvelopeSchema, type EnvelopeResponse } from '@/infra/messaging/protocol';
import { captureDocument } from '@/scanner/capture';
import { scanDocument } from '@/scanner/scanner';

const INSTALL_FLAG = '__jobpilotScannerInstalled';

/**
 * 以 unlisted script 形式构建，不声明 matches、不进入 content_scripts，
 * 由 background 在用户点击后通过 scripting.executeScript 按需注入。
 */
export default defineUnlistedScript(() => {
  const global = globalThis as Record<string, unknown>;
  if (global[INSTALL_FLAG] === true) {
    return;
  }
  global[INSTALL_FLAG] = true;

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id) {
      return false;
    }

    const parsed = EnvelopeSchema.safeParse(message);
    if (!parsed.success || !['content.scan', 'content.capture'].includes(parsed.data.type)) {
      return false;
    }

    const task =
      parsed.data.type === 'content.capture' ? captureDocument(document) : scanDocument(document);
    void task
      .then((result) => {
        const response: EnvelopeResponse = { id: parsed.data.id, ok: true, data: result };
        sendResponse(response);
      })
      .catch((error: unknown) => {
        const response: EnvelopeResponse = {
          id: parsed.data.id,
          ok: false,
          error: AppError.fromUnknown(error).toPayload(),
        };
        sendResponse(response);
      });

    return true;
  });
});
