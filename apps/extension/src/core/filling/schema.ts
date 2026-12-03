import { z } from 'zod';
import { FieldControlSchema } from '@jobpilot/shared';

/** 单个字段的填写指令。值已在扩展侧解析为页面可写入的形式。 */
export const FillActionSchema = z
  .object({
    fieldId: z.string().regex(/^f_[a-z0-9]{4,32}$/),
    label: z.string().min(1).max(200),
    control: FieldControlSchema,
    concept: z.string().max(80).nullable(),
    /** 单选/多选为多个 option value；文本为单元素。 */
    values: z.array(z.string().max(5000)).min(1).max(10),
    /** 展示值，用于下拉选项文本匹配与结果回显。 */
    display: z.string().max(5000),
    /** 来自匹配结果的置信度，仅用于历史记录。 */
    confidence: z.number().min(0).max(1).optional(),
    /** 用户是否在预览中手动修改过。 */
    edited: z.boolean().optional(),
    /** 依据路径，仅用于历史记录。 */
    evidencePath: z.string().max(200).nullable().optional(),
  })
  .strict();

export type FillAction = z.infer<typeof FillActionSchema>;

export const FILL_STATES = ['verified', 'mismatch', 'skipped', 'failed', 'unsupported'] as const;
export const FillStateSchema = z.enum(FILL_STATES);
export type FillState = z.infer<typeof FillStateSchema>;

export const FILL_REASONS = [
  'DANGEROUS_FIELD',
  'NOT_FOUND',
  'HIDDEN',
  'DISABLED',
  'READONLY',
  'OPTION_NOT_FOUND',
  'TYPE_MISMATCH',
  'SETTER_FAILED',
  'VERIFY_FAILED',
  'CIRCUIT_OPEN',
  'CUSTOM_SELECT_FAILED',
  'UNSUPPORTED_CONTROL',
  'MAX_LENGTH_TRUNCATED',
] as const;
export const FillReasonSchema = z.enum(FILL_REASONS);
export type FillReason = z.infer<typeof FillReasonSchema>;

export const BeforeStateSchema = z
  .object({
    kind: z.enum(['value', 'checked', 'text']),
    value: z.string().max(20000),
  })
  .strict();
export type BeforeState = z.infer<typeof BeforeStateSchema>;

export const FillFieldResultSchema = z
  .object({
    fieldId: z.string().max(40),
    label: z.string().max(200),
    state: FillStateSchema,
    expected: z.string().max(200),
    actual: z.string().max(200),
    reason: FillReasonSchema.nullable(),
    attempts: z.number().int().min(0).max(3),
    truncated: z.boolean(),
    strategy: z.string().max(40),
  })
  .strict();
export type FillFieldResult = z.infer<typeof FillFieldResultSchema>;

export const FillSummarySchema = z
  .object({
    total: z.number().int().min(0).max(500),
    verified: z.number().int().min(0).max(500),
    mismatch: z.number().int().min(0).max(500),
    skipped: z.number().int().min(0).max(500),
    failed: z.number().int().min(0).max(500),
    unsupported: z.number().int().min(0).max(500),
    durationMs: z.number().int().min(0).max(120000),
  })
  .strict();
export type FillSummary = z.infer<typeof FillSummarySchema>;

export const FillReportSchema = z
  .object({
    tabId: z.number().int().positive(),
    url: z.string().max(2000),
    filledAt: z.number().int().min(0),
    kind: z.enum(['fill', 'undo']),
    world: z.enum(['main', 'isolated']),
    results: z.array(FillFieldResultSchema).max(200),
    summary: FillSummarySchema,
    undo: z
      .object({
        token: z.string().min(1).max(64),
        expiresAt: z.number().int().min(0),
        count: z.number().int().min(0).max(200),
      })
      .nullable(),
  })
  .strict();
export type FillReport = z.infer<typeof FillReportSchema>;

/** 页面填写器返回的最小结构；background 必须校验后再落会话缓存。 */
export const FillerResultSchema = z
  .object({
    ok: z.literal(true),
    nonce: z.string().min(1).max(64),
    mode: z.enum(['fill', 'undo']),
    results: z.array(FillFieldResultSchema).max(200),
    summary: FillSummarySchema,
    undoEntries: z
      .array(
        z
          .object({
            fieldId: z.string().max(40),
            before: BeforeStateSchema,
          })
          .strict(),
      )
      .max(200),
  })
  .strict();

export type FillerResultPayload = z.infer<typeof FillerResultSchema>;

export const FillerFailureSchema = z
  .object({
    ok: z.literal(false),
    nonce: z.string().max(64),
    error: z.string().max(200),
  })
  .strict();

export type FillerFailurePayload = z.infer<typeof FillerFailureSchema>;
