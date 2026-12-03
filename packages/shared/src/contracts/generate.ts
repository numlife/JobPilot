import { z } from 'zod';
import { EvidenceItemSchema, UsageSchema } from './match';

export const GENERATION_TASKS = [
  'project_intro',
  'research_intro',
  'self_evaluation',
  'motivation',
  'job_question_answer',
  'cover_letter_snippet',
] as const;

export const GenerationTaskSchema = z.enum(GENERATION_TASKS);
export type GenerationTask = z.infer<typeof GenerationTaskSchema>;

export const GenerateRequestSchema = z
  .object({
    task: GenerationTaskSchema,
    question: z.string().min(1).max(1000),
    constraints: z
      .object({
        maxChars: z.number().int().min(1).max(5000),
        language: z.literal('zh-CN'),
        tone: z.enum(['professional', 'concise', 'warm']),
      })
      .strict(),
    evidence: z.array(EvidenceItemSchema).min(1).max(12),
    profileMeta: z
      .object({
        degree: z.string().max(40).nullable(),
        major: z.string().max(80).nullable(),
      })
      .strict(),
  })
  .strict();

export type GenerateRequest = z.infer<typeof GenerateRequestSchema>;

export const GENERATION_FLAGS = ['NEEDS_REVIEW', 'TRUNCATED', 'TEMPLATE_FALLBACK'] as const;

export const GenerationFlagSchema = z.enum(GENERATION_FLAGS);
export type GenerationFlag = z.infer<typeof GenerationFlagSchema>;

export const GenerateResponseSchema = z
  .object({
    text: z.string().min(1).max(8000),
    usedEvidenceIds: z.array(z.string().regex(/^ev_[a-z0-9]{4,24}$/)).max(12),
    confidence: z.number().min(0).max(1),
    flags: z.array(GenerationFlagSchema).max(3),
    usage: UsageSchema,
  })
  .strict();

export type GenerateResponse = z.infer<typeof GenerateResponseSchema>;
