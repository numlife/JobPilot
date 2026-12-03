import type { FieldDescriptor } from '@jobpilot/shared';
import { CONCEPT_BY_ID } from './concepts';
import { evidenceForConcept, resolveDisplay, type EvidenceIndex } from './evidence';
import { clamp, round2 } from './normalize';
import { isControlCompatible } from './tier2';
import type { ConceptScore, FieldMatch, ResolvedValue } from './types';

export interface MatchThresholds {
  autoSelectThreshold: number;
  minShowThreshold: number;
}

/** Tier3 结果：AI 只提供 evidenceId 与置信度。 */
export interface AiHint {
  evidenceId: string;
  confidence: number;
}

const CONFLICT_PENALTY = 0.15;
const SECTION_BONUS = 0.08;
const SECTION_MISMATCH_PENALTY = 0.12;
const AMBIGUITY_GAP = 0.03;

function sectionAdjustment(concept: string, field: FieldDescriptor): number {
  const definition = CONCEPT_BY_ID.get(concept);
  if (definition === undefined || definition.sectionAffinity === undefined) {
    return 0;
  }
  if (field.section === null || field.section.trim() === '') {
    return 0;
  }
  const section = field.section.replace(/\s+/g, '');
  const matched = definition.sectionAffinity.some((affinity) => {
    const target = affinity.replace(/\s+/g, '');
    return target.length >= 2 && (section.includes(target) || target.includes(section));
  });
  return matched ? SECTION_BONUS : -SECTION_MISMATCH_PENALTY;
}

function bestOf(scores: ConceptScore[], concept: string): number {
  return scores.find((item) => item.concept === concept)?.score ?? 0;
}

function layerCount(rule: number, semantic: number, ai: number): number {
  return [rule, 0.92 * semantic, 0.88 * ai].filter((score) => score >= 0.7).length;
}

export interface FuseInput {
  field: FieldDescriptor;
  tier1: ConceptScore[];
  tier2: ConceptScore[];
  ai: AiHint | null;
  index: EvidenceIndex;
  thresholds: MatchThresholds;
}

/**
 * 打分融合。公式见 PROJECT_SPEC §8「融合与置信度」。
 * 任何写入值都必须来自本地证据；AI 只影响概念与排序，不产生明文。
 */
export function fuseField(input: FuseInput): FieldMatch {
  const { field, tier1, tier2, ai, index, thresholds } = input;

  const aiConcept = ai === null ? null : (index.byId.get(ai.evidenceId)?.concept ?? null);
  const aiScore = ai === null || aiConcept === null ? 0 : ai.confidence;

  const concepts = new Set<string>([
    ...tier1.map((item) => item.concept),
    ...tier2.map((item) => item.concept),
  ]);
  if (aiConcept !== null) {
    concepts.add(aiConcept);
  }

  const ranked = [...concepts]
    .map((concept) => {
      const rule = bestOf(tier1, concept);
      const semantic = bestOf(tier2, concept);
      const llm = concept === aiConcept ? aiScore : 0;
      const base = Math.max(rule, 0.92 * semantic, 0.88 * llm);
      const agreement = 0.04 * Math.max(0, layerCount(rule, semantic, llm) - 1);
      // 区块亲和只用于同名候选排序；置信度不因「区块不匹配」而被压低。
      const ranking = base + agreement + sectionAdjustment(concept, field);
      const confidence = clamp(base + agreement, 0, 0.99);
      return { concept, confidence, ranking, rule, semantic, llm };
    })
    .sort((left, right) => right.ranking - left.ranking);

  const winner = ranked[0];
  if (winner === undefined || winner.confidence < thresholds.minShowThreshold) {
    return {
      fieldId: field.fieldId,
      label: field.label,
      control: field.control,
      concept: null,
      confidence: 0,
      tier: null,
      reasonCode: 'NONE',
      matchedBy: 'none',
      values: [],
      ambiguous: false,
      needsReview: true,
      unmatchedReason: 'NO_CANDIDATE',
    };
  }

  const definition = CONCEPT_BY_ID.get(winner.concept);
  if (definition === undefined) {
    return {
      fieldId: field.fieldId,
      label: field.label,
      control: field.control,
      concept: null,
      confidence: 0,
      tier: null,
      reasonCode: 'NONE',
      matchedBy: 'unknown-concept',
      values: [],
      ambiguous: false,
      needsReview: true,
      unmatchedReason: 'NO_CANDIDATE',
    };
  }

  if (!isControlCompatible(definition, field)) {
    return {
      fieldId: field.fieldId,
      label: field.label,
      control: field.control,
      concept: winner.concept,
      confidence: 0,
      tier: null,
      reasonCode: 'NONE',
      matchedBy: 'type-mismatch',
      values: [],
      ambiguous: false,
      needsReview: true,
      unmatchedReason: 'TYPE_MISMATCH',
    };
  }

  const conflicting = ranked.find(
    (item) =>
      item.concept !== winner.concept &&
      item.confidence >= 0.7 &&
      (item.rule >= 0.7 || item.semantic >= 0.7 || item.llm >= 0.7),
  );
  const conflictPenalty = conflicting === undefined ? 0 : CONFLICT_PENALTY;

  let entries = evidenceForConcept(index, winner.concept, field, 2);
  if (ai !== null && aiConcept === winner.concept) {
    const preferred = index.byId.get(ai.evidenceId);
    if (preferred !== undefined) {
      entries = [
        preferred,
        ...entries.filter((entry) => entry.evidenceId !== preferred.evidenceId),
      ];
    }
  }

  if (entries.length === 0) {
    return {
      fieldId: field.fieldId,
      label: field.label,
      control: field.control,
      concept: winner.concept,
      confidence: 0,
      tier: null,
      reasonCode: 'NONE',
      matchedBy: 'no-evidence',
      values: [],
      ambiguous: false,
      needsReview: true,
      unmatchedReason: 'NO_EVIDENCE',
    };
  }

  const values: ResolvedValue[] = [];
  let optionMissing = false;
  for (const entry of entries) {
    const resolved = resolveDisplay(entry, field.options);
    if (resolved.optionMissing) {
      optionMissing = true;
    }
    values.push({
      value: resolved.value,
      display: resolved.display,
      evidenceId: entry.evidenceId,
      kind: entry.kind,
      path: entry.path,
    });
  }

  let confidence = winner.confidence - conflictPenalty;
  if (optionMissing) {
    confidence = Math.min(confidence, 0.45);
  }
  confidence = round2(clamp(confidence, 0, 0.99));

  const nearTie = ranked.some(
    (item) =>
      item.concept !== winner.concept &&
      item.ranking >= 0.7 &&
      winner.ranking - item.ranking <= AMBIGUITY_GAP,
  );
  const multipleEntries = values.length > 1 && values[0]?.evidenceId !== values[1]?.evidenceId;
  const ambiguous = nearTie || multipleEntries;

  const tier: 1 | 2 | 3 =
    aiConcept === winner.concept && aiScore >= 0.7 && aiScore >= winner.rule
      ? 3
      : winner.rule >= winner.semantic
        ? 1
        : 2;

  const reasonCode =
    tier === 3
      ? 'SEMANTIC'
      : tier === 1
        ? 'EXACT_LABEL'
        : field.context !== null && field.context.trim() !== ''
          ? 'CONTEXT'
          : 'SEMANTIC';

  return {
    fieldId: field.fieldId,
    label: field.label,
    control: field.control,
    concept: winner.concept,
    confidence,
    tier,
    reasonCode,
    matchedBy:
      tier === 3
        ? 'ai:evidence'
        : winner.rule >= winner.semantic
          ? (tier1.find((item) => item.concept === winner.concept)?.matchedBy ?? 'rule')
          : 'semantic',
    values,
    ambiguous,
    needsReview: confidence < thresholds.autoSelectThreshold,
  };
}
