import { describe, expect, it } from 'vitest';
import { AppSettingsSchema, DEFAULT_SETTINGS, normalizeBaseUrl } from '@/core/settings/schema';

describe('AppSettingsSchema', () => {
  it('默认设置通过校验', () => {
    expect(AppSettingsSchema.safeParse(DEFAULT_SETTINGS).success).toBe(true);
  });

  it('拒绝展示阈值不小于自动勾选阈值', () => {
    const invalid = {
      ...DEFAULT_SETTINGS,
      match: { ...DEFAULT_SETTINGS.match, minShowThreshold: 0.9 },
    };
    expect(AppSettingsSchema.safeParse(invalid).success).toBe(false);
  });

  it('拒绝非 http/https 地址', () => {
    const invalid = {
      ...DEFAULT_SETTINGS,
      ai: { ...DEFAULT_SETTINGS.ai, baseUrl: 'ftp://127.0.0.1:8765' },
    };
    expect(AppSettingsSchema.safeParse(invalid).success).toBe(false);
  });

  it('拒绝未知字段（防止设置被静默注入）', () => {
    const invalid = { ...DEFAULT_SETTINGS, unexpected: true };
    expect(AppSettingsSchema.safeParse(invalid).success).toBe(false);
  });

  it('normalizeBaseUrl 去除空白与末尾斜杠', () => {
    expect(normalizeBaseUrl('  http://127.0.0.1:8765///  ')).toBe('http://127.0.0.1:8765');
  });
});
