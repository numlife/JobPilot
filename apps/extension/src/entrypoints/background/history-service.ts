import type { FillRecord, FillSession, HistoryStats, LearningStats } from '@/core/history/models';
import type { HistoryRepository } from '@/infra/db/repositories/history-repository';
import type { LearningRepository } from '@/infra/db/repositories/learning-repository';
import { readSettings } from '@/infra/settings/repository';
import { AppError } from '@/core/shared/errors';

export interface HistoryOverview {
  sessions: FillSession[];
  stats: HistoryStats;
  learning: LearningStats;
  retentionDays: number;
}

export interface HistoryDetail {
  session: FillSession | null;
  records: FillRecord[];
}

export class HistoryService {
  constructor(
    private readonly history: HistoryRepository,
    private readonly learning: LearningRepository,
  ) {}

  async list(limit = 50): Promise<HistoryOverview> {
    const settings = await readSettings();
    const retentionDays = settings.privacy.retentionDays;
    await this.history.purge(retentionDays);
    return {
      sessions: await this.history.list(limit),
      stats: await this.history.stats(),
      learning: await this.learning.stats(),
      retentionDays,
    };
  }

  detail(id: string): Promise<HistoryDetail> {
    return this.history.detail(id);
  }

  async remove(id: string): Promise<void> {
    await this.history.remove(id);
  }

  async clear(): Promise<void> {
    await this.history.clear();
  }

  async clearLearning(): Promise<void> {
    await this.learning.clear();
  }

  async exportFile(): Promise<{ fileName: string; content: string; mimeType: string }> {
    const data = await this.history.exportAll();
    if (data.sessions.length === 0) {
      throw new AppError('E_STATE_INVALID', '没有可导出的填写历史');
    }
    const stamp = new Date().toISOString().slice(0, 10);
    return {
      fileName: `jobpilot-history-${stamp}.json`,
      content: JSON.stringify(data, null, 2),
      mimeType: 'application/json',
    };
  }
}
