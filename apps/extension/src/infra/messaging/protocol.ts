import { z } from 'zod';
import { FieldDescriptorSchema, GENERATION_TASKS, ScanSummarySchema } from '@jobpilot/shared';
import { FillActionSchema } from '@/core/filling/schema';
import {
  BasicInfoInputSchema,
  JobIntentInputSchema,
  PROFILE_SECTIONS,
  ProfileCreateSchema,
  ProfileMetaInputSchema,
  type Profile,
} from '@/core/profile/models';
import { AppSettingsSchema } from '@/core/settings/schema';

export const PROTOCOL_VERSION = 1 as const;

export const MESSAGE_TYPES = [
  'app.ping',
  'settings.get',
  'settings.update',
  'ai.health',
  'security.status',
  'security.initialize',
  'security.unlock',
  'security.lock',
  'security.changePassphrase',
  'security.reset',
  'profile.list',
  'profile.get',
  'profile.create',
  'profile.update',
  'profile.delete',
  'profile.duplicate',
  'profile.setDefault',
  'profile.saveBasics',
  'profile.saveJobIntent',
  'profile.saveSection',
  'profile.search',
  'profile.export',
  'profile.import',
  'capture.scan',
  'capture.save',
  'content.capture',
  'scan.start',
  'scan.last',
  'match.run',
  'match.last',
  'fill.run',
  'fill.undo',
  'fill.last',
  'history.list',
  'history.detail',
  'history.delete',
  'history.clear',
  'history.export',
  'history.clearLearning',
  'security.aiTokenStatus',
  'security.setAiToken',
  'permissions.status',
  'permissions.revokeSites',
  'generate.run',
  'generate.saveQa',
  'content.scan',
] as const;

export const MessageTypeSchema = z.enum(MESSAGE_TYPES);
export type MessageType = z.infer<typeof MessageTypeSchema>;

export const EnvelopeSchema = z
  .object({
    protocolVersion: z.literal(PROTOCOL_VERSION),
    id: z.string().min(8).max(64),
    type: MessageTypeSchema,
    sentAt: z.number().int().nonnegative(),
    payload: z.unknown(),
  })
  .strict();

export type Envelope = z.infer<typeof EnvelopeSchema>;

export const ErrorPayloadSchema = z
  .object({
    code: z.string().min(1).max(64),
    message: z.string().min(1).max(2000),
    retryable: z.boolean(),
    details: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export type ErrorPayload = z.infer<typeof ErrorPayloadSchema>;

export const EnvelopeResponseSchema = z.discriminatedUnion('ok', [
  z.object({ id: z.string(), ok: z.literal(true), data: z.unknown() }).strict(),
  z.object({ id: z.string(), ok: z.literal(false), error: ErrorPayloadSchema }).strict(),
]);

export type EnvelopeResponse =
  { id: string; ok: true; data: unknown } | { id: string; ok: false; error: ErrorPayload };

export const SettingsUpdatePayloadSchema = z.object({ settings: AppSettingsSchema }).strict();
export type SettingsUpdatePayload = z.infer<typeof SettingsUpdatePayloadSchema>;

export const AiHealthPayloadSchema = z
  .object({
    baseUrl: z.url().max(300).optional(),
    timeoutMs: z.number().int().min(1000).max(60000).optional(),
  })
  .strict();

export type AiHealthPayload = z.infer<typeof AiHealthPayloadSchema>;

export interface PingResult {
  version: string;
  protocolVersion: number;
}

export interface AiHealthResult {
  reachable: boolean;
  latencyMs: number;
  status: number | null;
  version: string | null;
  model: string | null;
  error: string | null;
}

const PassphraseSchema = z.string().min(8).max(128);

export const SecurityPassphrasePayloadSchema = z.object({ passphrase: PassphraseSchema }).strict();
export type SecurityPassphrasePayload = z.infer<typeof SecurityPassphrasePayloadSchema>;

export const SecurityChangePassphrasePayloadSchema = z
  .object({ current: PassphraseSchema, next: PassphraseSchema })
  .strict();
export type SecurityChangePassphrasePayload = z.infer<typeof SecurityChangePassphrasePayloadSchema>;

export const SecurityResetPayloadSchema = z.object({ confirm: z.literal('DELETE') }).strict();
export type SecurityResetPayload = z.infer<typeof SecurityResetPayloadSchema>;

export const ProfileIdPayloadSchema = z.object({ id: z.uuid() }).strict();
export type ProfileIdPayload = z.infer<typeof ProfileIdPayloadSchema>;

export const ProfileCreatePayloadSchema = ProfileCreateSchema;
export type ProfileCreatePayload = z.infer<typeof ProfileCreatePayloadSchema>;

export const ProfileUpdatePayloadSchema = ProfileMetaInputSchema.extend({ id: z.uuid() }).strict();
export type ProfileUpdatePayload = z.infer<typeof ProfileUpdatePayloadSchema>;

export const ProfileDuplicatePayloadSchema = z
  .object({ id: z.uuid(), name: z.string().min(1).max(80) })
  .strict();
export type ProfileDuplicatePayload = z.infer<typeof ProfileDuplicatePayloadSchema>;

export const ProfileSaveBasicsPayloadSchema = z
  .object({ profileId: z.uuid(), input: BasicInfoInputSchema })
  .strict();
export type ProfileSaveBasicsPayload = z.infer<typeof ProfileSaveBasicsPayloadSchema>;

export const ProfileSaveJobIntentPayloadSchema = z
  .object({ profileId: z.uuid(), input: JobIntentInputSchema })
  .strict();
export type ProfileSaveJobIntentPayload = z.infer<typeof ProfileSaveJobIntentPayloadSchema>;

export const ProfileSaveSectionPayloadSchema = z
  .object({
    profileId: z.uuid(),
    section: z.enum(PROFILE_SECTIONS),
    inputs: z.array(z.unknown()).max(100),
  })
  .strict();
export type ProfileSaveSectionPayload = z.infer<typeof ProfileSaveSectionPayloadSchema>;

export const ProfileSearchPayloadSchema = z.object({ query: z.string().max(100) }).strict();
export type ProfileSearchPayload = z.infer<typeof ProfileSearchPayloadSchema>;

export const ProfileExportPayloadSchema = z
  .object({
    id: z.uuid(),
    format: z.enum(['json', 'encrypted']),
    passphrase: PassphraseSchema.optional(),
  })
  .strict();
export type ProfileExportPayload = z.infer<typeof ProfileExportPayloadSchema>;

export const ProfileImportPayloadSchema = z
  .object({
    content: z.string().min(1).max(5_000_000),
    format: z.enum(['json', 'encrypted']),
    passphrase: PassphraseSchema.optional(),
    name: z.string().min(1).max(80).optional(),
  })
  .strict();
export type ProfileImportPayload = z.infer<typeof ProfileImportPayloadSchema>;

export interface SecurityStatusResult {
  initialized: boolean;
  unlocked: boolean;
  autoLockMinutes: number;
}

export interface ProfileSearchItem {
  profile: Profile;
  fullName: string;
  headline: string;
}

export interface ExportedFileResult {
  fileName: string;
  content: string;
  mimeType: string;
}

export const ScanStartPayloadSchema = z
  .object({ tabId: z.number().int().positive().optional() })
  .strict();

export const MatchRunPayloadSchema = ScanStartPayloadSchema;

export const FillRunPayloadSchema = z
  .object({
    tabId: z.number().int().positive().optional(),
    profileId: z.uuid().optional(),
    actions: z.array(FillActionSchema).min(1).max(200),
  })
  .strict();
export type FillRunPayload = z.infer<typeof FillRunPayloadSchema>;

export const FillUndoPayloadSchema = z.object({ token: z.string().min(1).max(64) }).strict();
export type FillUndoPayload = z.infer<typeof FillUndoPayloadSchema>;

export const HistoryListPayloadSchema = z
  .object({ limit: z.number().int().min(1).max(200).optional() })
  .strict();
export type HistoryListPayload = z.infer<typeof HistoryListPayloadSchema>;

export const HistoryIdPayloadSchema = z.object({ id: z.string().min(1).max(64) }).strict();
export type HistoryIdPayload = z.infer<typeof HistoryIdPayloadSchema>;

export const AiTokenPayloadSchema = z.object({ token: z.string().max(200).nullable() }).strict();
export type AiTokenPayload = z.infer<typeof AiTokenPayloadSchema>;

export const GenerateRunPayloadSchema = z
  .object({
    task: z.enum(GENERATION_TASKS),
    question: z.string().min(1).max(1000),
    maxChars: z.number().int().min(1).max(5000),
    tone: z.enum(['professional', 'concise', 'warm']),
  })
  .strict();
export type GenerateRunPayload = z.infer<typeof GenerateRunPayloadSchema>;

export const GenerateSaveQaPayloadSchema = z
  .object({
    question: z.string().min(1).max(500),
    answer: z.string().min(1).max(5000),
    maxChars: z.number().int().min(1).max(5000).nullable(),
  })
  .strict();
export type GenerateSaveQaPayload = z.infer<typeof GenerateSaveQaPayloadSchema>;
export type ScanStartPayload = z.infer<typeof ScanStartPayloadSchema>;

export const ScanReportSchema = z
  .object({
    scannedAt: z.number().int().min(0),
    tabId: z.number().int().positive(),
    page: z
      .object({
        url: z.string().max(2000),
        title: z.string().max(500),
        host: z.string().max(200),
      })
      .strict(),
    fields: z.array(FieldDescriptorSchema).max(800),
    summary: ScanSummarySchema,
  })
  .strict();
export type ScanReport = z.infer<typeof ScanReportSchema>;

export function createEnvelope(type: MessageType, payload: unknown): Envelope {
  return {
    protocolVersion: PROTOCOL_VERSION,
    id: crypto.randomUUID(),
    type,
    sentAt: Date.now(),
    payload,
  };
}
