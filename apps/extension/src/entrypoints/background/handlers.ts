import { z } from 'zod';
import { CaptureSaveSchema } from '@/core/profile/capture';
import { browser } from 'wxt/browser';
import { AppError } from '@/core/shared/errors';
import { checkAiHealth } from '@/infra/ai/health';
import {
  AiHealthPayloadSchema,
  EnvelopeSchema,
  PROTOCOL_VERSION,
  ProfileCreatePayloadSchema,
  ProfileDuplicatePayloadSchema,
  ProfileExportPayloadSchema,
  ProfileIdPayloadSchema,
  ProfileImportPayloadSchema,
  ProfileSaveBasicsPayloadSchema,
  ProfileSaveJobIntentPayloadSchema,
  ProfileSaveSectionPayloadSchema,
  ProfileSearchPayloadSchema,
  ProfileUpdatePayloadSchema,
  SecurityChangePassphrasePayloadSchema,
  SecurityPassphrasePayloadSchema,
  AiTokenPayloadSchema,
  FillRunPayloadSchema,
  GenerateRunPayloadSchema,
  GenerateSaveQaPayloadSchema,
  HistoryIdPayloadSchema,
  HistoryListPayloadSchema,
  FillUndoPayloadSchema,
  MatchRunPayloadSchema,
  ScanStartPayloadSchema,
  SecurityResetPayloadSchema,
  SettingsUpdatePayloadSchema,
  type Envelope,
  type EnvelopeResponse,
  type PingResult,
} from '@/infra/messaging/protocol';
import { readSettings, writeSettings } from '@/infra/settings/repository';
import type { AppServices } from './container';

const EmptyPayloadSchema = z.object({}).strict();

function parsePayload<T>(schema: z.ZodType<T>, payload: unknown): T {
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new AppError('E_PROTOCOL_INVALID', '消息参数不合法', {
      details: { issues: parsed.error.issues.map((issue) => issue.path.join('.') || 'root') },
    });
  }
  return parsed.data;
}

async function handle(envelope: Envelope, services: AppServices): Promise<unknown> {
  switch (envelope.type) {
    case 'app.ping': {
      parsePayload(EmptyPayloadSchema, envelope.payload);
      const result: PingResult = {
        version: browser.runtime.getManifest().version,
        protocolVersion: PROTOCOL_VERSION,
      };
      return result;
    }

    case 'settings.get': {
      parsePayload(EmptyPayloadSchema, envelope.payload);
      return readSettings();
    }

    case 'settings.update': {
      const payload = parsePayload(SettingsUpdatePayloadSchema, envelope.payload);
      const saved = await writeSettings(payload.settings);
      services.security.setAutoLockMinutes(saved.security.autoLockMinutes);
      return saved;
    }

    case 'ai.health': {
      const payload = parsePayload(AiHealthPayloadSchema, envelope.payload);
      if (payload.baseUrl !== undefined && payload.timeoutMs !== undefined) {
        return checkAiHealth(payload.baseUrl, payload.timeoutMs);
      }
      const settings = await readSettings();
      return checkAiHealth(
        payload.baseUrl ?? settings.ai.baseUrl,
        payload.timeoutMs ?? settings.ai.timeoutMs,
      );
    }

    case 'security.status': {
      parsePayload(EmptyPayloadSchema, envelope.payload);
      return services.security.status();
    }

    case 'security.initialize': {
      const payload = parsePayload(SecurityPassphrasePayloadSchema, envelope.payload);
      return services.security.initialize(payload.passphrase);
    }

    case 'security.unlock': {
      const payload = parsePayload(SecurityPassphrasePayloadSchema, envelope.payload);
      return services.security.unlock(payload.passphrase);
    }

    case 'security.lock': {
      parsePayload(EmptyPayloadSchema, envelope.payload);
      return services.security.lock();
    }

    case 'security.changePassphrase': {
      const payload = parsePayload(SecurityChangePassphrasePayloadSchema, envelope.payload);
      return services.security.changePassphrase(payload.current, payload.next);
    }

    case 'security.reset': {
      parsePayload(SecurityResetPayloadSchema, envelope.payload);
      return services.security.resetAll();
    }

    case 'profile.list': {
      parsePayload(EmptyPayloadSchema, envelope.payload);
      return services.profiles.listProfiles();
    }

    case 'profile.get': {
      const payload = parsePayload(ProfileIdPayloadSchema, envelope.payload);
      return services.profiles.getBundle(payload.id);
    }

    case 'profile.create': {
      const payload = parsePayload(ProfileCreatePayloadSchema, envelope.payload);
      return services.profiles.createProfile(payload);
    }

    case 'profile.update': {
      const payload = parsePayload(ProfileUpdatePayloadSchema, envelope.payload);
      return services.profiles.updateProfileMeta(payload.id, {
        name: payload.name,
        targetRole: payload.targetRole,
      });
    }

    case 'profile.delete': {
      const payload = parsePayload(ProfileIdPayloadSchema, envelope.payload);
      await services.profiles.deleteProfile(payload.id);
      return { ok: true };
    }

    case 'profile.duplicate': {
      const payload = parsePayload(ProfileDuplicatePayloadSchema, envelope.payload);
      return services.profiles.duplicateProfile(payload.id, payload.name);
    }

    case 'profile.setDefault': {
      const payload = parsePayload(ProfileIdPayloadSchema, envelope.payload);
      await services.profiles.setDefault(payload.id);
      return { ok: true };
    }

    case 'profile.saveBasics': {
      const payload = parsePayload(ProfileSaveBasicsPayloadSchema, envelope.payload);
      await services.profiles.saveBasics(payload.profileId, payload.input);
      return { ok: true };
    }

    case 'profile.saveJobIntent': {
      const payload = parsePayload(ProfileSaveJobIntentPayloadSchema, envelope.payload);
      await services.profiles.saveJobIntent(payload.profileId, payload.input);
      return { ok: true };
    }

    case 'profile.saveSection': {
      const payload = parsePayload(ProfileSaveSectionPayloadSchema, envelope.payload);
      await services.profiles.saveSection(payload.profileId, payload.section, payload.inputs);
      return { ok: true };
    }

    case 'profile.search': {
      const payload = parsePayload(ProfileSearchPayloadSchema, envelope.payload);
      return services.profiles.search(payload.query);
    }

    case 'profile.export': {
      const payload = parsePayload(ProfileExportPayloadSchema, envelope.payload);
      return payload.passphrase === undefined
        ? services.profiles.exportProfile(payload.id, payload.format)
        : services.profiles.exportProfile(payload.id, payload.format, payload.passphrase);
    }

    case 'capture.scan': {
      const payload = parsePayload(ScanStartPayloadSchema, envelope.payload);
      return services.capture.scan(payload.tabId);
    }
    case 'capture.save': {
      const payload = parsePayload(CaptureSaveSchema, envelope.payload);
      return services.profiles.createCapturedProfile(payload.name, payload.fields);
    }
    case 'scan.start': {
      const payload = parsePayload(ScanStartPayloadSchema, envelope.payload);
      return services.scanner.scan(payload.tabId);
    }

    case 'scan.last': {
      parsePayload(EmptyPayloadSchema, envelope.payload);
      return services.scanner.last();
    }

    case 'match.run': {
      const payload = parsePayload(MatchRunPayloadSchema, envelope.payload);
      return services.matches.run(payload.tabId);
    }

    case 'match.last': {
      parsePayload(EmptyPayloadSchema, envelope.payload);
      return services.matches.last();
    }

    case 'fill.run': {
      const payload = parsePayload(FillRunPayloadSchema, envelope.payload);
      return services.filler.run(payload.tabId, payload.actions, payload.profileId);
    }

    case 'fill.undo': {
      const payload = parsePayload(FillUndoPayloadSchema, envelope.payload);
      return services.filler.undo(payload.token);
    }

    case 'fill.last': {
      parsePayload(EmptyPayloadSchema, envelope.payload);
      return services.filler.last();
    }

    case 'history.list': {
      const payload = parsePayload(HistoryListPayloadSchema, envelope.payload);
      return services.history.list(payload.limit);
    }

    case 'history.detail': {
      const payload = parsePayload(HistoryIdPayloadSchema, envelope.payload);
      return services.history.detail(payload.id);
    }

    case 'history.delete': {
      const payload = parsePayload(HistoryIdPayloadSchema, envelope.payload);
      await services.history.remove(payload.id);
      return { ok: true };
    }

    case 'history.clear': {
      parsePayload(EmptyPayloadSchema, envelope.payload);
      await services.history.clear();
      return { ok: true };
    }

    case 'history.clearLearning': {
      parsePayload(EmptyPayloadSchema, envelope.payload);
      await services.history.clearLearning();
      return { ok: true };
    }

    case 'history.export': {
      parsePayload(EmptyPayloadSchema, envelope.payload);
      return services.history.exportFile();
    }

    case 'security.aiTokenStatus': {
      parsePayload(EmptyPayloadSchema, envelope.payload);
      return { configured: await services.security.aiTokenConfigured() };
    }

    case 'security.setAiToken': {
      const payload = parsePayload(AiTokenPayloadSchema, envelope.payload);
      await services.security.setAiToken(payload.token);
      return { configured: await services.security.aiTokenConfigured() };
    }

    case 'permissions.status': {
      parsePayload(EmptyPayloadSchema, envelope.payload);
      return services.permissions.status();
    }

    case 'permissions.revokeSites': {
      parsePayload(EmptyPayloadSchema, envelope.payload);
      return services.permissions.revokeSites();
    }

    case 'generate.run': {
      const payload = parsePayload(GenerateRunPayloadSchema, envelope.payload);
      return services.generator.run(payload);
    }

    case 'generate.saveQa': {
      const payload = parsePayload(GenerateSaveQaPayloadSchema, envelope.payload);
      return services.generator.saveToQa(payload);
    }

    case 'content.capture':
    case 'content.scan': {
      throw new AppError('E_PROTOCOL_UNKNOWN_TYPE', 'content.scan 仅由内容脚本处理');
    }

    case 'profile.import': {
      const payload = parsePayload(ProfileImportPayloadSchema, envelope.payload);
      return services.profiles.importProfile(
        payload.content,
        payload.format,
        payload.passphrase,
        payload.name,
      );
    }

    default: {
      const exhaustive: never = envelope.type;
      throw new AppError('E_PROTOCOL_UNKNOWN_TYPE', `未知消息类型: ${String(exhaustive)}`);
    }
  }
}

async function dispatch(envelope: Envelope, services: AppServices): Promise<EnvelopeResponse> {
  try {
    const data = await handle(envelope, services);
    return { id: envelope.id, ok: true, data };
  } catch (error) {
    return { id: envelope.id, ok: false, error: AppError.fromUnknown(error).toPayload() };
  }
}

/**
 * Background 的消息入口。
 * - 只接受本扩展上下文（sender.id 校验）
 * - 信封与 payload 均做 Zod 校验
 * - 使用 sendResponse + return true，兼容 Chrome 与 Firefox 的异步响应
 */
export function registerMessageHandlers(services: AppServices): void {
  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id || !sender.url?.startsWith(browser.runtime.getURL('/'))) {
      return false;
    }

    const parsed = EnvelopeSchema.safeParse(message);
    if (!parsed.success) {
      const response: EnvelopeResponse = {
        id: 'invalid',
        ok: false,
        error: new AppError('E_PROTOCOL_INVALID', '消息格式非法').toPayload(),
      };
      sendResponse(response);
      return true;
    }

    void dispatch(parsed.data, services).then((response) => {
      sendResponse(response);
    });
    return true;
  });
}
