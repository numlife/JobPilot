import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, type BrowserContext } from '@playwright/test';

const EXTENSION_PATH = resolve('apps/extension/.output/chrome-mv3');

export interface ExtensionSession {
  context: BrowserContext;
  extensionId: string;
  url: (path: string) => string;
  dispose: () => Promise<void>;
}

export interface LaunchOptions {
  /** 浏览器通道：默认 chromium（Playwright 下载）；'msedge' 使用本机 Edge。 */
  channel?: 'chromium' | 'msedge';
  /** 扩展产物目录，默认 chrome-mv3。 */
  extensionPath?: string;
}

/**
 * 启动带扩展的 Chromium 内核浏览器。
 * 必须使用完整浏览器（chromium / msedge），headless shell 不支持扩展。
 */
export async function launchExtension(options: LaunchOptions = {}): Promise<ExtensionSession> {
  const extensionPath = options.extensionPath ?? EXTENSION_PATH;
  const userDataDir = mkdtempSync(join(tmpdir(), 'jobpilot-e2e-'));
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: true,
    channel: options.channel ?? 'chromium',
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });

  let worker = context.serviceWorkers()[0];
  if (worker === undefined) {
    worker = await context.waitForEvent('serviceworker', { timeout: 15_000 });
  }

  const extensionId = new URL(worker.url()).host;

  return {
    context,
    extensionId,
    url: (path: string) => `chrome-extension://${extensionId}/${path}`,
    async dispose() {
      await context.close();
      rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}
