import { browser } from 'wxt/browser';
import { AppError } from '@/core/shared/errors';
import {
  FillerFailureSchema,
  FillerResultSchema,
  FillReportSchema,
  type BeforeState,
  type FillAction,
  type FillFieldResult,
  type FillReport,
} from '@/core/filling/schema';
import { splitUrl } from '@/core/history/signature';
import type { HistoryRepository } from '@/infra/db/repositories/history-repository';
import type { LearningRepository } from '@/infra/db/repositories/learning-repository';
import { readSettings } from '@/infra/settings/repository';
import { activeTabId, assertWebUrl } from './tabs';

const FILLER_FILE = '/filler.js' as const;
const LAST_FILL_KEY = 'jobpilot.lastFill.v1';
const UNDO_KEY = 'jobpilot.undo.v1';
const FILL_TIMEOUT_MS = 15_000;
const UNDO_TTL_MS = 5 * 60 * 1000;

interface UndoRecord {
  token: string;
  tabId: number;
  url: string;
  createdAt: number;
  expiresAt: number;
  actions: FillAction[];
  entries: Array<{ fieldId: string; before: BeforeState }>;
}

interface FillerEnvelope {
  ok: true;
  nonce: string;
  mode: 'fill' | 'undo';
  results: FillFieldResult[];
  summary: FillReport['summary'];
  undoEntries: UndoRecord['entries'];
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new AppError('E_FILL_TIMEOUT', '页面填写超时，请重试'));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

function mapFillError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  const message = error instanceof Error ? error.message : String(error);
  if (
    /cannot access|navigat|no tab with id|frame with id|message port closed|context invalidated|being loaded/i.test(
      message,
    )
  ) {
    return new AppError('E_PAGE_CHANGED', '页面已跳转或无法访问，请重新扫描', { cause: error });
  }
  return new AppError('E_FILL_FAILED', '页面填写失败', { cause: error });
}

/**
 * 填写编排：注入 → 调用 → 校验返回 → 会话缓存。
 * 结果通过 executeScript 返回值回传，页面脚本无法伪造。
 */
export class FillService {
  constructor(
    private readonly history: HistoryRepository,
    private readonly learning: LearningRepository,
  ) {}

  async run(tabId: number | undefined, actions: FillAction[], profileId = ''): Promise<FillReport> {
    if (actions.length === 0) {
      throw new AppError('E_FILL_NO_ACTIONS', '没有选择要填写的字段');
    }
    const targetId = tabId ?? (await activeTabId());
    const tab = await browser.tabs.get(targetId);
    const url = assertWebUrl(tab.url);

    const nonce = crypto.randomUUID();
    const payload = {
      nonce,
      mode: 'fill' as const,
      actions,
    };

    const { envelope, world } = await this.execute(targetId, payload);
    const after = await browser.tabs.get(targetId);
    if (after.url !== tab.url) {
      throw new AppError('E_PAGE_CHANGED', '页面在填写过程中跳转，结果未确认');
    }

    const undo: FillReport['undo'] =
      envelope.undoEntries.length > 0
        ? {
            token: crypto.randomUUID(),
            expiresAt: Date.now() + UNDO_TTL_MS,
            count: envelope.undoEntries.length,
          }
        : null;

    const report: FillReport = {
      tabId: targetId,
      url,
      filledAt: Date.now(),
      kind: 'fill',
      world,
      results: envelope.results,
      summary: envelope.summary,
      undo,
    };

    FillReportSchema.parse(report);

    await browser.storage.session.set({ [LAST_FILL_KEY]: report });
    await this.record(report, actions, profileId);
    if (undo !== null) {
      const record: UndoRecord = {
        token: undo.token,
        tabId: targetId,
        url,
        createdAt: report.filledAt,
        expiresAt: undo.expiresAt,
        actions,
        entries: envelope.undoEntries,
      };
      await browser.storage.session.set({ [UNDO_KEY]: record });
    } else {
      await browser.storage.session.remove(UNDO_KEY);
    }

    return report;
  }

  private async record(
    report: FillReport,
    actions: FillAction[],
    profileId: string,
  ): Promise<void> {
    try {
      await this.history.record(report, { profileId, actions });
      const settings = await readSettings();
      if (!settings.match.learnFromEdits) {
        return;
      }
      const { host } = splitUrl(report.url);
      const actionById = new Map(actions.map((action) => [action.fieldId, action]));
      for (const result of report.results) {
        const action = actionById.get(result.fieldId);
        if (
          result.state !== 'verified' ||
          action === undefined ||
          action.concept === null ||
          action.edited === true
        ) {
          continue;
        }
        await this.learning.recordHit(host, action.label, action.control, action.concept);
      }
    } catch {
      // 历史/学习失败不影响填写结果。
    }
  }

  async undo(token: string): Promise<FillReport> {
    const stored: Record<string, unknown> = await browser.storage.session.get(UNDO_KEY);
    const raw = stored[UNDO_KEY] as UndoRecord | undefined;
    if (raw === undefined || raw.token !== token) {
      throw new AppError('E_UNDO_EXPIRED', '没有可撤销的填写记录');
    }
    if (Date.now() > raw.expiresAt) {
      await browser.storage.session.remove(UNDO_KEY);
      throw new AppError('E_UNDO_EXPIRED', '撤销窗口已过期（5 分钟）');
    }

    const tab = await browser.tabs.get(raw.tabId).catch(() => null);
    if (tab === null || tab.url !== raw.url) {
      throw new AppError('E_PAGE_CHANGED', '页面已跳转，无法撤销');
    }

    const nonce = crypto.randomUUID();
    const { envelope, world } = await this.execute(raw.tabId, {
      nonce,
      mode: 'undo',
      actions: raw.actions,
      restore: raw.entries,
    });

    const report: FillReport = {
      tabId: raw.tabId,
      url: raw.url,
      filledAt: Date.now(),
      kind: 'undo',
      world,
      results: envelope.results,
      summary: envelope.summary,
      undo: null,
    };

    FillReportSchema.parse(report);
    await browser.storage.session.set({ [LAST_FILL_KEY]: report });
    await browser.storage.session.remove(UNDO_KEY);
    return report;
  }

  async last(): Promise<FillReport | null> {
    const stored: Record<string, unknown> = await browser.storage.session.get(LAST_FILL_KEY);
    const parsed = FillReportSchema.safeParse(stored[LAST_FILL_KEY]);
    return parsed.success ? parsed.data : null;
  }

  private async execute(
    tabId: number,
    payload: {
      nonce: string;
      mode: 'fill' | 'undo';
      actions: FillAction[];
      restore?: UndoRecord['entries'];
    },
  ): Promise<{ envelope: FillerEnvelope; world: 'main' | 'isolated' }> {
    let world: 'main' | 'isolated' = 'main';
    try {
      await browser.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        files: [FILLER_FILE],
      });
    } catch {
      world = 'isolated';
      await browser.scripting.executeScript({
        target: { tabId },
        files: [FILLER_FILE],
      });
    }

    const json = JSON.stringify(payload);
    let raw: unknown;
    try {
      const injectionResults = await withTimeout(
        browser.scripting.executeScript({
          target: { tabId },
          world: world === 'main' ? 'MAIN' : 'ISOLATED',
          func: (input: string) => {
            const api = (globalThis as Record<string, unknown>).__jobpilotFiller as
              { run?: (value: string) => unknown } | undefined;
            if (api?.run === undefined) {
              return { ok: false, nonce: '', error: 'FILLER_NOT_READY' };
            }
            return api.run(input);
          },
          args: [json],
        }),
        FILL_TIMEOUT_MS,
      );
      raw = injectionResults[0]?.result;
    } catch (error) {
      throw mapFillError(error);
    }

    const failure = FillerFailureSchema.safeParse(raw);
    if (failure.success) {
      if (failure.data.error === 'FILLER_NOT_READY') {
        throw new AppError('E_FILL_FAILED', '填写器未能注入当前页面');
      }
      throw new AppError('E_FILL_FAILED', '页面填写器执行失败');
    }

    const parsed = FillerResultSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError('E_FILL_FAILED', '页面返回的填写结果不符合契约');
    }
    if (parsed.data.nonce !== payload.nonce) {
      throw new AppError('E_FILL_FAILED', '填写结果与请求不匹配');
    }

    return { envelope: parsed.data as FillerEnvelope, world };
  }
}
