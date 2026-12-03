import { browser } from 'wxt/browser';

export interface KeyValueStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
}

export function createBrowserLocalStore(): KeyValueStore {
  return {
    async get(key) {
      const stored: Record<string, unknown> = await browser.storage.local.get(key);
      return stored[key];
    },
    async set(key, value) {
      await browser.storage.local.set({ [key]: value });
    },
    async remove(key) {
      await browser.storage.local.remove(key);
    },
  };
}

export function createBrowserSessionStore(): KeyValueStore {
  const area = browser.storage.session;
  if (area === undefined) {
    throw new Error('当前浏览器不支持 storage.session，无法保存解锁状态');
  }
  return {
    async get(key) {
      const stored: Record<string, unknown> = await area.get(key);
      return stored[key];
    },
    async set(key, value) {
      await area.set({ [key]: value });
    },
    async remove(key) {
      await area.remove(key);
    },
  };
}

export class MemoryKeyValueStore implements KeyValueStore {
  private readonly values = new Map<string, unknown>();

  async get(key: string): Promise<unknown> {
    return this.values.get(key);
  }

  async set(key: string, value: unknown): Promise<void> {
    this.values.set(key, value);
  }

  async remove(key: string): Promise<void> {
    this.values.delete(key);
  }
}
