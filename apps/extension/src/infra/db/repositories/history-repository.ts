import type { FillAction, FillReport } from '@/core/filling/schema';
import type { FillRecord, FillSession, HistoryExport, HistoryStats } from '@/core/history/models';
import { splitUrl } from '@/core/history/signature';
import { redact } from '@/infra/logging/redact';
import type { JobPilotDB } from '../database';

const MAX_PURGE_PER_RUN = 500;

async function hashValue(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex.slice(0, 16);
}

export interface RecordContext {
  profileId: string;
  actions: FillAction[];
}

/** 历史仓储：写入会话与逐字段快照，绝不保存字段明文。 */
export class HistoryRepository {
  constructor(private readonly db: JobPilotDB) {}

  async record(report: FillReport, context: RecordContext): Promise<FillSession> {
    const { host, path } = splitUrl(report.url);
    const startedAt = report.filledAt - report.summary.durationMs;
    const session: FillSession = {
      id: crypto.randomUUID(),
      profileId: context.profileId,
      host,
      path,
      startedAt,
      finishedAt: report.filledAt,
      world: report.world,
      mode: report.kind,
      total: report.summary.total,
      verified: report.summary.verified,
      mismatch: report.summary.mismatch,
      failed: report.summary.failed,
      skipped: report.summary.skipped,
      unsupported: report.summary.unsupported,
    };

    const actionById = new Map(context.actions.map((action) => [action.fieldId, action]));
    const records: FillRecord[] = [];
    for (const result of report.results) {
      const action = actionById.get(result.fieldId);
      records.push({
        id: crypto.randomUUID(),
        sessionId: session.id,
        fieldId: result.fieldId,
        label: redact(result.label).slice(0, 60),
        concept: action?.concept ?? null,
        state: result.state,
        reason: result.reason,
        confidence: action?.confidence ?? null,
        edited: action?.edited ?? false,
        evidencePath:
          action?.evidencePath === undefined || action.evidencePath === null
            ? null
            : redact(action.evidencePath).slice(0, 120),
        valueHash:
          action === undefined || action.display === '' ? null : await hashValue(action.display),
        host,
        createdAt: report.filledAt,
      });
    }

    await this.db.transaction('rw', [this.db.fills, this.db.fillRecords], async () => {
      await this.db.fills.add(session);
      if (records.length > 0) {
        await this.db.fillRecords.bulkAdd(records);
      }
    });

    return session;
  }

  async list(limit = 50): Promise<FillSession[]> {
    return this.db.fills.orderBy('startedAt').reverse().limit(limit).toArray();
  }

  async detail(id: string): Promise<{ session: FillSession | null; records: FillRecord[] }> {
    const session = (await this.db.fills.get(id)) ?? null;
    // 主键为随机 UUID，where().toArray() 顺序不稳定；按 (createdAt, fieldId) 排序保证确定性。
    const records =
      session === null
        ? []
        : await this.db.fillRecords
            .where('sessionId')
            .equals(id)
            .sortBy('createdAt')
            .then((rows) =>
              rows.sort((a, b) => a.createdAt - b.createdAt || a.fieldId.localeCompare(b.fieldId)),
            );
    return { session, records };
  }

  async remove(id: string): Promise<void> {
    await this.db.transaction('rw', [this.db.fills, this.db.fillRecords], async () => {
      await this.db.fillRecords.where('sessionId').equals(id).delete();
      await this.db.fills.delete(id);
    });
  }

  async clear(): Promise<void> {
    await this.db.transaction('rw', [this.db.fills, this.db.fillRecords], async () => {
      await this.db.fills.clear();
      await this.db.fillRecords.clear();
    });
  }

  /** 按保留天数清理，单次最多 500 条，避免阻塞 Service Worker。 */
  async purge(retentionDays: number, now = Date.now()): Promise<number> {
    if (retentionDays <= 0) {
      return 0;
    }
    const cutoff = now - retentionDays * 24 * 60 * 60 * 1000;
    const expired = await this.db.fills
      .where('startedAt')
      .below(cutoff)
      .limit(MAX_PURGE_PER_RUN)
      .toArray();
    if (expired.length === 0) {
      return 0;
    }
    await this.db.transaction('rw', [this.db.fills, this.db.fillRecords], async () => {
      for (const session of expired) {
        await this.db.fillRecords.where('sessionId').equals(session.id).delete();
      }
      await this.db.fills.bulkDelete(expired.map((session) => session.id));
    });
    return expired.length;
  }

  async stats(): Promise<HistoryStats> {
    const sessions = await this.db.fills.count();
    const verified = await this.db.fillRecords.where('state').equals('verified').count();
    const last = await this.db.fills.orderBy('startedAt').last();
    return { sessions, verified, lastFilledAt: last?.finishedAt ?? null };
  }

  async exportAll(): Promise<HistoryExport> {
    const sessions = await this.db.fills.orderBy('startedAt').limit(1000).toArray();
    const records = await this.db.fillRecords.limit(5000).toArray();
    return {
      format: 'jobpilot-history',
      version: 1,
      exportedAt: Date.now(),
      sessions,
      records,
    };
  }
}
