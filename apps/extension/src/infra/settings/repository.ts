import { browser } from 'wxt/browser';
import {
  AppSettingsSchema,
  DEFAULT_SETTINGS,
  normalizeBaseUrl,
  type AppSettings,
} from '@/core/settings/schema';
import { AppError } from '@/core/shared/errors';

export const SETTINGS_KEY = 'jobpilot.settings.v1';

export async function readSettings(): Promise<AppSettings> {
  const stored: Record<string, unknown> = await browser.storage.local.get(SETTINGS_KEY);
  const parsed = AppSettingsSchema.safeParse(stored[SETTINGS_KEY]);
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}

export async function writeSettings(input: AppSettings): Promise<AppSettings> {
  const normalized: AppSettings = {
    ...input,
    ai: { ...input.ai, baseUrl: normalizeBaseUrl(input.ai.baseUrl) },
  };

  const parsed = AppSettingsSchema.safeParse(normalized);
  if (!parsed.success) {
    throw new AppError('E_SETTINGS_INVALID', parsed.error.issues[0]?.message ?? '设置内容不合法', {
      details: { issues: parsed.error.issues.map((issue) => issue.path.join('.') || 'root') },
    });
  }

  await browser.storage.local.set({ [SETTINGS_KEY]: parsed.data });
  return parsed.data;
}
