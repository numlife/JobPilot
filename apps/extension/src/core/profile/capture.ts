import { z } from 'zod';
import { FieldDescriptorSchema, ScanSummarySchema } from '@jobpilot/shared';
import { CONCEPT_BY_ID, sectionMatches } from '@/core/matching/concepts';
import { scoreTier1 } from '@/core/matching/tier1';
import { scoreTier2 } from '@/core/matching/tier2';
import type { FieldDescriptor } from '@jobpilot/shared';

export const CapturedFieldSchema = z
  .object({
    id: z.string().min(1).max(64),
    label: z.string().min(1).max(200),
    section: z.string().max(200).nullable(),
    value: z.string().trim().min(1).max(5000),
    concept: z
      .string()
      .max(80)
      .nullable()
      .refine((value) => value === null || CONCEPT_BY_ID.has(value), '请选择有效的资料字段'),
  })
  .strict();
export type CapturedField = z.infer<typeof CapturedFieldSchema>;

export const CapturedFieldsSchema = z
  .array(CapturedFieldSchema)
  .max(500)
  .refine(
    (fields) => fields.reduce((size, field) => size + field.value.length, 0) <= 100_000,
    '采集内容过多，请分成不同简历版本保存',
  )
  .refine((fields) => new Set(fields.map((field) => field.id)).size === fields.length);

export const CaptureResultSchema = z
  .object({
    entries: z
      .array(z.object({ field: FieldDescriptorSchema, value: z.string().max(5000) }).strict())
      .max(500),
    summary: ScanSummarySchema,
    omitted: z.number().int().min(0),
  })
  .strict();
export type CaptureResult = z.infer<typeof CaptureResultSchema>;

export const CapturePreviewSchema = z
  .object({
    fields: CapturedFieldsSchema,
    summary: ScanSummarySchema,
    omitted: z.number().int().min(0),
  })
  .strict();
export type CapturePreview = z.infer<typeof CapturePreviewSchema>;

export const CaptureSaveSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    fields: CapturedFieldsSchema.refine((fields) => fields.length > 0, '请至少选择一项资料'),
  })
  .strict();

/** 只根据标签、控件和区块归类；不向模型发送网页中已填写的内容。 */
export function suggestCaptureConcept(field: FieldDescriptor): string | null {
  const ranked = [...scoreTier1(field), ...scoreTier2(field)]
    .filter((item) => CONCEPT_BY_ID.get(item.concept)?.controlAffinity.includes(field.control))
    .map((item) => ({
      ...item,
      ranking:
        item.score +
        (sectionMatches(field.section, CONCEPT_BY_ID.get(item.concept)?.sectionAffinity)
          ? 0.08
          : 0),
    }))
    .sort((left, right) => right.ranking - left.ranking);
  const winner = ranked[0];
  if (winner === undefined || winner.score < 0.7) return null;
  const rival = ranked.find((item) => item.concept !== winner.concept);
  return rival !== undefined && winner.ranking - rival.ranking < 0.03 ? null : winner.concept;
}
