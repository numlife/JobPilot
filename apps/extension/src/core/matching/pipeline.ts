import type { EvidenceItem, FieldDescriptor } from '@jobpilot/shared';
import type { ProfileBundle } from '@/core/profile/models';
import { CONCEPT_BY_ID } from './concepts';
import {
  buildEvidenceIndex,
  compactEvidence,
  evidenceForConcept,
  type EvidenceEntry,
  type EvidenceIndex,
} from './evidence';
import { fuseField, type AiHint, type MatchThresholds } from './fusion';
import { scoreTier1 } from './tier1';
import { scoreTier2 } from './tier2';
import type { ConceptScore, FieldMatch } from './types';

export interface LocalMatchResult {
  matches: FieldMatch[];
  evidence: EvidenceItem[];
  index: EvidenceIndex;
}

export interface MatchFieldsInput {
  profile: ProfileBundle;
  fields: FieldDescriptor[];
  thresholds: MatchThresholds;
  /** Tier3 结果，按 fieldId 索引；缺省时只跑本地匹配。 */
  aiHints?: ReadonlyMap<string, AiHint>;
  /** 站点学习映射：标签签名 → 概念。 */
  historyMappings?: ReadonlyMap<string, string>;
}

/**
 * 本地三级匹配的 Tier1+Tier2 部分，并可合并 Tier3 结果。
 * 同一证据集合同时用于：本地还原明文、构造 AI 请求。
 */
export function matchFieldsLocally(input: MatchFieldsInput): LocalMatchResult {
  const index = buildEvidenceIndex(input.profile);
  const matches: FieldMatch[] = [];
  const conceptsByField = new Map<string, ConceptScore[]>();

  for (const field of input.fields) {
    const tier1 = scoreTier1(field, input.historyMappings);
    const tier2 = scoreTier2(field);
    conceptsByField.set(
      field.fieldId,
      [...tier1, ...tier2].sort((left, right) => right.score - left.score).slice(0, 4),
    );
    matches.push(
      fuseField({
        field,
        tier1,
        tier2,
        ai: input.aiHints?.get(field.fieldId) ?? null,
        index,
        thresholds: input.thresholds,
      }),
    );
  }

  return { matches, evidence: collectEvidence(index, input.fields, conceptsByField), index };
}

/** 只收集「可能被用到」的证据，控制请求体积。 */
function collectEvidence(
  index: EvidenceIndex,
  fields: FieldDescriptor[],
  conceptsByField: Map<string, ConceptScore[]>,
): EvidenceItem[] {
  const entries: EvidenceEntry[] = [];
  let hasOpenEnded = false;

  for (const field of fields) {
    if (field.control === 'textarea' || field.maxLength === null) {
      hasOpenEnded = true;
    }
    const candidates = conceptsByField.get(field.fieldId) ?? [];
    for (const candidate of candidates.slice(0, 2)) {
      const definition = CONCEPT_BY_ID.get(candidate.concept);
      if (definition === undefined) {
        continue;
      }
      entries.push(...evidenceForConcept(index, candidate.concept, field, 2));
    }
  }

  if (hasOpenEnded && index.qa.length > 0) {
    entries.push(...index.qa.slice(0, 8).map((item) => item.entry));
  }

  return compactEvidence(entries);
}

/** 汇总统计，供 UI 直接渲染。 */
export function summarize(
  matches: FieldMatch[],
  options: { degraded: boolean; aiUsed: boolean; durationMs: number; autoSelectThreshold: number },
): {
  total: number;
  matched: number;
  highConfidence: number;
  needsReview: number;
  unmatched: number;
  degraded: boolean;
  durationMs: number;
  aiUsed: boolean;
} {
  const matched = matches.filter((match) => match.concept !== null && match.values.length > 0);
  return {
    total: matches.length,
    matched: matched.length,
    highConfidence: matched.filter((match) => !match.needsReview && !match.ambiguous).length,
    needsReview: matched.filter((match) => match.needsReview || match.ambiguous).length,
    unmatched: matches.length - matched.length,
    degraded: options.degraded,
    durationMs: options.durationMs,
    aiUsed: options.aiUsed,
  };
}

export function conceptLabel(concept: string | null): string {
  if (concept === null) {
    return '未识别';
  }
  const definition = CONCEPT_BY_ID.get(concept);
  return definition?.aliases.zh[0] ?? concept;
}

export function conceptHint(concept: string | null): string {
  if (concept === null) {
    return '—';
  }
  return CONCEPT_BY_ID.get(concept)?.concept ?? concept;
}
