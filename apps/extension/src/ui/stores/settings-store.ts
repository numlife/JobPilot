import { create } from 'zustand';
import type { AppSettings } from '@/core/settings/schema';
import { AppError } from '@/core/shared/errors';
import { sendMessage } from '@/infra/messaging/client';

type Status = 'idle' | 'loading' | 'saving' | 'error';

interface SettingsState {
  settings: AppSettings | null;
  status: Status;
  error: string | null;
  load: () => Promise<void>;
  save: (next: AppSettings) => Promise<boolean>;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof AppError ? error.message : fallback;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: null,
  status: 'idle',
  error: null,

  async load() {
    if (get().status === 'loading') {
      return;
    }
    set({ status: 'loading', error: null });
    try {
      const settings = await sendMessage<AppSettings>('settings.get', {});
      set({ settings, status: 'idle' });
    } catch (error) {
      set({ status: 'error', error: messageOf(error, '设置加载失败') });
    }
  },

  async save(next) {
    set({ status: 'saving', error: null });
    try {
      const settings = await sendMessage<AppSettings>('settings.update', { settings: next });
      set({ settings, status: 'idle' });
      return true;
    } catch (error) {
      set({ status: 'error', error: messageOf(error, '设置保存失败') });
      return false;
    }
  },
}));
