import { z } from 'zod';

/** 扫描器支持的控件种类。新增种类必须同步填写策略矩阵。 */
export const FIELD_CONTROLS = [
  'text',
  'textarea',
  'select',
  'radio',
  'checkbox',
  'date',
  'contenteditable',
  'custom-select',
] as const;

export const FieldControlSchema = z.enum(FIELD_CONTROLS);
export type FieldControl = z.infer<typeof FieldControlSchema>;

export const FieldOptionSchema = z
  .object({
    value: z.string().max(200),
    label: z.string().max(200),
  })
  .strict();

export type FieldOption = z.infer<typeof FieldOptionSchema>;

export const FieldConstraintsSchema = z
  .object({
    pattern: z.string().max(500).nullable(),
    min: z.number().nullable(),
    max: z.number().nullable(),
  })
  .strict();

export type FieldConstraints = z.infer<typeof FieldConstraintsSchema>;

/** 标签来源，用于置信度校准：placeholder / name 推断出的标签可信度更低。 */
export const FIELD_LABEL_SOURCES = [
  'label',
  'aria',
  'placeholder',
  'nearby',
  'name',
  'fallback',
] as const;

export const FieldLabelSourceSchema = z.enum(FIELD_LABEL_SOURCES);
export type FieldLabelSource = z.infer<typeof FieldLabelSourceSchema>;

/**
 * 发送给 AI 的字段描述（已脱敏）。
 * 故意不包含 selector / DOM path / 页面 URL / 用户已填值。
 * `nameHint` 是 name/id 属性分词后的提示串，不是选择器。
 */
export const FieldDescriptorSchema = z
  .object({
    fieldId: z.string().regex(/^f_[a-z0-9]{4,32}$/, 'fieldId 必须形如 f_xxxxxxxx'),
    label: z.string().min(1).max(200),
    control: FieldControlSchema,
    inputType: z.string().max(40).optional(),
    nameHint: z.string().max(80).optional(),
    labelSource: FieldLabelSourceSchema.optional(),
    required: z.boolean(),
    maxLength: z.number().int().positive().max(20000).nullable(),
    options: z.array(FieldOptionSchema).max(200),
    section: z.string().max(120).nullable(),
    context: z.string().max(240).nullable(),
    autocomplete: z.string().max(60).nullable(),
    constraints: FieldConstraintsSchema,
    hasValue: z.boolean(),
    index: z.number().int().min(0).max(1000),
  })
  .strict();

export type FieldDescriptor = z.infer<typeof FieldDescriptorSchema>;

export const ScanSummarySchema = z
  .object({
    total: z.number().int().min(0).max(5000),
    fillable: z.number().int().min(0).max(5000),
    skippedHidden: z.number().int().min(0).max(5000),
    skippedDangerous: z.number().int().min(0).max(5000),
    skippedUnsupported: z.number().int().min(0).max(5000),
    durationMs: z.number().int().min(0).max(60000),
    truncated: z.boolean(),
  })
  .strict();

export type ScanSummary = z.infer<typeof ScanSummarySchema>;

export const ScanResultSchema = z
  .object({
    fields: z.array(FieldDescriptorSchema).max(800),
    summary: ScanSummarySchema,
  })
  .strict();

export type ScanResult = z.infer<typeof ScanResultSchema>;
