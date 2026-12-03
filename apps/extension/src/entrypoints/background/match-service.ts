import { browser } from 'wxt/browser';
import { AppError } from '@/core/shared/errors';
import type { ProfileService } from '@/application/profile-service';
import type { SecurityService } from '@/application/security-service';
import { matchFieldsLocally, summarize } from '@/core/matching/pipeline';
import type { MatchRunResult } from '@/core/matching/types';
import type { AiHint } from '@/core/matching/fusion';
import { requestMatches } from '@/infra/ai/client';
import type { LearningRepository } from '@/infra/db/repositories/learning-repository';
import { readSettings } from '@/infra/settings/repository';
import type { ScanService } from './scan-service';

const LAST_MATCH_KEY = 'jobpilot.lastMatch.v1';

/**
 * 匹配编排：扫描 → 本地 Tier1/2 → 可选 Tier3 → 融合 → 会话缓存。
 * AI 失败只降级，不影响主流程。
 */
export class MatchService {
  constructor(
    private readonly profiles: ProfileService,
    private readonly scanner: ScanService,
    private readonly security: SecurityService,
    private readonly learning: LearningRepository,
  ) {}

  async run(tabId?: number): Promise<MatchRunResult> {
    const startedAt = Date.now();
    const scan = await this.scanner.scan(tabId);

    const status = await this.security.status();
    if (!status.initialized) {
      throw new AppError('E_CRYPTO_NOT_INITIALIZED', '请先在「个人资料」中创建资料库');
    }
    if (!status.unlocked) {
      throw new AppError('E_CRYPTO_LOCKED', '资料库已锁定，请先解锁');
    }

    const profiles = await this.profiles.listProfiles();
    const profile = profiles.find((item) => item.isDefault === 1) ?? profiles[0];
    if (profile === undefined) {
      throw new AppError('E_PROFILE_NOT_FOUND', '请先创建一份个人资料');
    }

    const bundle = await this.profiles.getBundle(profile.id);
    const settings = await readSettings();
    const thresholds = {
      autoSelectThreshold: settings.match.autoSelectThreshold,
      minShowThreshold: settings.match.minShowThreshold,
    };

    const historyMappings = settings.match.learnFromEdits
      ? await this.learning.lookup(scan.page.host)
      : undefined;

    const local = matchFieldsLocally({
      profile: bundle,
      fields: scan.fields,
      thresholds,
      ...(historyMappings === undefined ? {} : { historyMappings }),
    });

    let matches = local.matches;
    let degraded = false;
    let aiUsed = false;

    if (settings.ai.enabled && local.evidence.length > 0 && scan.fields.length > 0) {
      try {
        const token = await this.security.getAiToken().catch(() => null);
        const response = await requestMatches({
          settings,
          fields: scan.fields,
          evidence: local.evidence,
          traceId: crypto.randomUUID(),
          ...(token === null ? {} : { token }),
        });
        const hints = new Map<string, AiHint>();
        for (const match of response.matches) {
          if (match.evidenceId !== null) {
            hints.set(match.fieldId, {
              evidenceId: match.evidenceId,
              confidence: match.confidence,
            });
          }
        }
        const refined = matchFieldsLocally({
          profile: bundle,
          fields: scan.fields,
          thresholds,
          aiHints: hints,
          ...(historyMappings === undefined ? {} : { historyMappings }),
        });
        // Tier3 只能补充或改写，不能把本地已匹配的字段变空。
        const localByField = new Map(local.matches.map((match) => [match.fieldId, match]));
        matches = refined.matches.map((match) => {
          const fallback = localByField.get(match.fieldId);
          if (match.values.length === 0 && fallback !== undefined && fallback.values.length > 0) {
            return fallback;
          }
          return match;
        });
        aiUsed = true;
        degraded = response.degraded;
      } catch {
        // 降级：保留本地结果，UI 明示 AI 不可用。不把异常细节写进结果，避免泄漏。
        degraded = true;
      }
    }

    const result: MatchRunResult = {
      tabId: scan.tabId,
      page: scan.page,
      profileId: profile.id,
      matches,
      summary: summarize(matches, {
        degraded,
        aiUsed,
        durationMs: Date.now() - startedAt,
        autoSelectThreshold: thresholds.autoSelectThreshold,
      }),
    };

    await browser.storage.session.set({ [LAST_MATCH_KEY]: result });
    return result;
  }

  async last(): Promise<MatchRunResult | null> {
    const stored: Record<string, unknown> = await browser.storage.session.get(LAST_MATCH_KEY);
    const value = stored[LAST_MATCH_KEY];
    if (typeof value !== 'object' || value === null) {
      return null;
    }
    const candidate = value as Partial<MatchRunResult>;
    if (!Array.isArray(candidate.matches) || typeof candidate.tabId !== 'number') {
      return null;
    }
    return value as MatchRunResult;
  }
}
