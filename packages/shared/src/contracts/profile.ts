import { z } from 'zod';

/**
 * 需要字段级加密的资料路径（JSON Pointer）。
 * 新增敏感字段必须同时登记到这里与 core/profile/sensitive.ts，否则视为缺陷。
 */
export const SENSITIVE_PROFILE_PATHS = [
  '/capturedFields',
  '/basics/birthDate',
  '/basics/phone',
  '/basics/email',
  '/basics/wechat',
  '/basics/idNumber',
  '/jobIntents/salaryMin',
  '/jobIntents/salaryMax',
] as const;

export type SensitiveProfilePath = (typeof SENSITIVE_PROFILE_PATHS)[number];

export const ProfileSummarySchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().min(1).max(80),
    isDefault: z.boolean(),
    targetRole: z.string().max(80).nullable(),
    updatedAt: z.number().int().min(0),
  })
  .strict();

export type ProfileSummary = z.infer<typeof ProfileSummarySchema>;
