import { z } from 'zod';

const httpUrlSchema = z
  .url()
  .max(300)
  .refine((value) => value.startsWith('http://') || value.startsWith('https://'), {
    message: '仅支持 http/https 地址',
  });

export const RetentionDaysSchema = z.union([
  z.literal(30),
  z.literal(90),
  z.literal(180),
  z.literal(0),
]);

export type RetentionDays = z.infer<typeof RetentionDaysSchema>;

/**
 * 扩展设置。所有入口（popup / dashboard / 未来导入）都必须经过本 schema 校验。
 * 阈值关系（minShow < autoSelect）在对象级 refine 中保证。
 */
export const AppSettingsSchema = z
  .object({
    ai: z
      .object({
        enabled: z.boolean(),
        baseUrl: httpUrlSchema,
        model: z.string().max(120),
        timeoutMs: z.number().int().min(1000).max(60000),
      })
      .strict(),
    match: z
      .object({
        autoSelectThreshold: z.number().min(0.5).max(0.99),
        minShowThreshold: z.number().min(0).max(0.9),
        learnFromEdits: z.boolean(),
      })
      .strict(),
    privacy: z
      .object({
        storeValues: z.boolean(),
        retentionDays: RetentionDaysSchema,
      })
      .strict(),
    security: z
      .object({
        autoLockMinutes: z.number().int().min(0).max(240),
      })
      .strict(),
    ui: z
      .object({
        locale: z.literal('zh-CN'),
        theme: z.literal('light'),
      })
      .strict(),
  })
  .strict()
  .refine((settings) => settings.match.minShowThreshold < settings.match.autoSelectThreshold, {
    message: '展示阈值必须小于自动勾选阈值',
    path: ['match', 'minShowThreshold'],
  });

export type AppSettings = z.infer<typeof AppSettingsSchema>;

export const DEFAULT_SETTINGS: AppSettings = {
  ai: {
    enabled: false,
    baseUrl: 'http://127.0.0.1:8765',
    model: 'qwen2.5:14b-instruct',
    timeoutMs: 45000,
  },
  match: {
    autoSelectThreshold: 0.85,
    minShowThreshold: 0.55,
    learnFromEdits: true,
  },
  privacy: {
    storeValues: false,
    retentionDays: 90,
  },
  security: {
    autoLockMinutes: 15,
  },
  ui: {
    locale: 'zh-CN',
    theme: 'light',
  },
};

/** 去掉末尾斜杠，避免拼接出 //health。 */
export function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, '');
}
