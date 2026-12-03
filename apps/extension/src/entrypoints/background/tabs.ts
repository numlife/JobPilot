import { browser } from 'wxt/browser';
import { AppError } from '@/core/shared/errors';

/** 当前窗口的活动标签页；没有则抛 E_NO_ACTIVE_TAB。 */
export async function activeTabId(): Promise<number> {
  const tabs = await browser.tabs.query({ active: true, currentWindow: true });
  const tabId = tabs[0]?.id;
  if (tabId === undefined) {
    throw new AppError('E_NO_ACTIVE_TAB', '没有可用的标签页');
  }
  return tabId;
}

/** 仅允许 http/https 页面，避免在浏览器内置页注入。 */
export function assertWebUrl(url: string | undefined): string {
  if (url === undefined || !/^https?:\/\//i.test(url)) {
    throw new AppError('E_NO_ACTIVE_TAB', '仅支持 http/https 网页');
  }
  return url.slice(0, 2000);
}
