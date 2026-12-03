import type { FillReason, FillState } from '@/core/filling/schema';

/** 一次填写会话的摘要。不含任何明文值。 */
export interface FillSession {
  id: string;
  profileId: string;
  host: string;
  path: string;
  startedAt: number;
  finishedAt: number;
  world: 'main' | 'isolated';
  mode: 'fill' | 'undo';
  total: number;
  verified: number;
  mismatch: number;
  failed: number;
  skipped: number;
  unsupported: number;
}

/** 单字段结果快照：只存哈希与元信息。 */
export interface FillRecord {
  id: string;
  sessionId: string;
  fieldId: string;
  label: string;
  concept: string | null;
  state: FillState;
  reason: FillReason | null;
  confidence: number | null;
  edited: boolean;
  evidencePath: string | null;
  valueHash: string | null;
  host: string;
  createdAt: number;
}

/** 站点级学习结果：host + 标签签名 → 概念。 */
export interface FieldMapping {
  id: string;
  hostPattern: string;
  labelSignature: string;
  concept: string;
  hitCount: number;
  missCount: number;
  weight: number;
  updatedAt: number;
}

export interface HistoryStats {
  sessions: number;
  verified: number;
  lastFilledAt: number | null;
}

export interface LearningStats {
  count: number;
  lastUpdatedAt: number | null;
}

export interface HistoryExport {
  format: 'jobpilot-history';
  version: 1;
  exportedAt: number;
  sessions: FillSession[];
  records: FillRecord[];
}
