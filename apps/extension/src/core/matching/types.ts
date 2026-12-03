import type { FieldControl } from '@jobpilot/shared';
import type { EvidenceKind } from '@jobpilot/shared';

/** 概念值类型：决定可控件范围与默认控件偏好。 */
export type ConceptValueType =
  'shortText' | 'longText' | 'date' | 'month' | 'enum' | 'boolean' | 'number' | 'list';

export interface ConceptDef {
  /** 全局唯一概念标识，形如 `education.school`。 */
  concept: string;
  /** 资料库字段路径模板，`{i}` 表示集合下标。 */
  pathTemplate: string;
  valueType: ConceptValueType;
  /** 中英别名。中文别名会参与 Tier1/Tier2 打分。 */
  aliases: { zh: string[]; en: string[] };
  /** 标准 autocomplete token（HTML 规范），精确命中给最高分。 */
  autocompleteTokens?: string[];
  /** 允许的控件类型；不在此列直接判为不兼容。 */
  controlAffinity: FieldControl[];
  /** 区块名亲和列表，用于同名字段消歧。 */
  sectionAffinity?: string[];
  /** 对应证据类别。 */
  kind: EvidenceKind;
  /** 是否含敏感信息（仅用于 UI 提示，不参与打分）。 */
  sensitive?: boolean;
}

/** 单层打分结果。 */
export interface ConceptScore {
  concept: string;
  score: number;
  matchedBy: string;
}

export interface LocalCandidate extends ConceptScore {
  tier: 1 | 2;
}

/** 本地解析出的可填值。 */
export interface ResolvedValue {
  /** 实际写入值（select 为 option.value）。 */
  value: string;
  /** 展示值（select 为 option.label）。 */
  display: string;
  evidenceId: string;
  kind: EvidenceKind;
  /** 人类可读来源路径，如「教育经历 › 浙江大学 › 学校」。 */
  path: string;
}

export interface FieldMatch {
  fieldId: string;
  label: string;
  control: FieldControl;
  concept: string | null;
  confidence: number;
  tier: 1 | 2 | 3 | null;
  reasonCode: 'EXACT_LABEL' | 'SEMANTIC' | 'CONTEXT' | 'HISTORY' | 'NONE';
  matchedBy: string;
  values: ResolvedValue[];
  /** 存在多个候选需要用户选择。 */
  ambiguous: boolean;
  /** 低于自动勾选阈值。 */
  needsReview: boolean;
  /** 未匹配原因，仅在 concept 为 null 时出现。 */
  unmatchedReason?: 'NO_EVIDENCE' | 'TYPE_MISMATCH' | 'AMBIGUOUS' | 'NO_CANDIDATE';
}

export interface MatchSummary {
  total: number;
  matched: number;
  highConfidence: number;
  needsReview: number;
  unmatched: number;
  degraded: boolean;
  durationMs: number;
  /** Tier3 是否真正参与（false 表示仅本地匹配）。 */
  aiUsed: boolean;
}

export interface MatchRunResult {
  tabId: number;
  page: { url: string; title: string; host: string };
  profileId: string;
  matches: FieldMatch[];
  summary: MatchSummary;
}
