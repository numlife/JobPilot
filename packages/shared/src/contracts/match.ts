import { z } from 'zod';
import { FieldDescriptorSchema } from './field';

export const EVIDENCE_KINDS = [
  'basic',
  'education',
  'work',
  'project',
  'skill',
  'certificate',
  'award',
  'jobIntent',
  'qa',
] as const;

export const EvidenceKindSchema = z.enum(EVIDENCE_KINDS);
export type EvidenceKind = z.infer<typeof EvidenceKindSchema>;

/**
 * 候选证据：由扩展在本地从资料库检索并切片后发送。
 * evidenceId 只在单次请求内有效，服务端不得复用或持久化。
 */
export const EvidenceItemSchema = z
  .object({
    evidenceId: z.string().regex(/^ev_[a-z0-9]{4,24}$/),
    text: z.string().min(1).max(300),
    kind: EvidenceKindSchema,
    tags: z.array(z.string().max(40)).max(12),
    charCount: z.number().int().min(0).max(300),
  })
  .strict();

export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

export const MATCH_REASON_CODES = [
  'EXACT_LABEL',
  'SEMANTIC',
  'CONTEXT',
  'HISTORY',
  'NONE',
] as const;

export const MatchReasonCodeSchema = z.enum(MATCH_REASON_CODES);
export type MatchReasonCode = z.infer<typeof MatchReasonCodeSchema>;

export const UnmatchedReasonCodeSchema = z.enum([
  'NO_EVIDENCE',
  'TYPE_MISMATCH',
  'AMBIGUOUS',
  'NO_CANDIDATE',
]);

export type UnmatchedReasonCode = z.infer<typeof UnmatchedReasonCodeSchema>;

export const MatchRequestSchema = z
  .object({
    locale: z.literal('zh-CN'),
    mode: z.enum(['form', 'questionnaire']),
    fields: z.array(FieldDescriptorSchema).min(1).max(200),
    evidence: z.array(EvidenceItemSchema).max(40),
    options: z
      .object({
        maxSuggestionsPerField: z.number().int().min(1).max(3),
        allowCompose: z.boolean(),
      })
      .strict(),
  })
  .strict();

export type MatchRequest = z.infer<typeof MatchRequestSchema>;

export const MatchSuggestionSchema = z
  .object({
    fieldId: z.string().regex(/^f_[a-z0-9]{4,32}$/),
    evidenceId: z
      .string()
      .regex(/^ev_[a-z0-9]{4,24}$/)
      .nullable(),
    confidence: z.number().min(0).max(1),
    reasonCode: MatchReasonCodeSchema,
    alternates: z
      .array(
        z
          .object({
            evidenceId: z.string().regex(/^ev_[a-z0-9]{4,24}$/),
            confidence: z.number().min(0).max(1),
          })
          .strict(),
      )
      .max(2),
  })
  .strict();

export type MatchSuggestion = z.infer<typeof MatchSuggestionSchema>;

export const UnmatchedFieldSchema = z
  .object({
    fieldId: z.string().regex(/^f_[a-z0-9]{4,32}$/),
    reasonCode: UnmatchedReasonCodeSchema,
  })
  .strict();

export type UnmatchedField = z.infer<typeof UnmatchedFieldSchema>;

export const UsageSchema = z
  .object({
    promptTokens: z.number().int().min(0),
    completionTokens: z.number().int().min(0),
  })
  .strict();

export type Usage = z.infer<typeof UsageSchema>;

export const MatchResponseSchema = z
  .object({
    matches: z.array(MatchSuggestionSchema).max(200),
    unmatched: z.array(UnmatchedFieldSchema).max(200),
    model: z.string().max(120),
    provider: z.string().max(60),
    usage: UsageSchema,
    degraded: z.boolean(),
    traceId: z.string().min(1).max(64),
  })
  .strict();

export type MatchResponse = z.infer<typeof MatchResponseSchema>;
