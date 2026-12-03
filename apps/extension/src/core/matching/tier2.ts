import type { FieldDescriptor } from '@jobpilot/shared';
import { CONCEPTS, sectionMatches } from './concepts';
import { clamp, diceCoefficient, jaccard, normalizeLabel, tokenize } from './normalize';
import type { ConceptDef, ConceptScore } from './types';

/**
 * Tier2 语义打分：字符相似 + 词元相似 + 分支上下文 + 区块先验 + 类型兼容。
 * 与 Tier1 互补——Tier1 靠词典命中，Tier2 容忍改写与近义表达。
 */

const MIN_SCORE = 0.35;
const MAX_SCORE = 0.9;

function aliasSimilarity(text: string, concept: ConceptDef): number {
  const target = normalizeLabel(text);
  if (target === '') {
    return 0;
  }
  const targetTokens = tokenize(target);
  let best = 0;
  for (const alias of [...concept.aliases.zh, ...concept.aliases.en]) {
    const normalized = normalizeLabel(alias);
    if (normalized === '') {
      continue;
    }
    if (normalized.length < 2) {
      if (target === normalized) {
        best = 1;
      }
      continue;
    }
    const dice = diceCoefficient(target, normalized);
    const containment =
      target.includes(normalized) || normalized.includes(target)
        ? Math.min(normalized.length, target.length) / Math.max(normalized.length, target.length)
        : 0;
    const tokenScore = jaccard(targetTokens, tokenize(normalized));
    const score = 0.5 * dice + 0.35 * containment + 0.15 * tokenScore;
    if (score > best) {
      best = score;
    }
  }
  return best;
}

/** 控件类型硬门禁：不兼容直接判 0。 */
export function isControlCompatible(
  concept: ConceptDef,
  field: Pick<FieldDescriptor, 'control'>,
): boolean {
  return concept.controlAffinity.includes(field.control);
}

export function scoreTier2(field: FieldDescriptor): ConceptScore[] {
  const label = field.label;
  const context = field.context ?? '';
  const nameHint = field.nameHint ?? '';
  const results: ConceptScore[] = [];

  for (const concept of CONCEPTS) {
    if (!isControlCompatible(concept, field)) {
      continue;
    }

    const labelScore = aliasSimilarity(label, concept);
    let score = labelScore;

    if (context !== '') {
      const contextScore = aliasSimilarity(context, concept);
      score = labelScore === 0 ? contextScore * 0.55 : labelScore * 0.8 + contextScore * 0.2;
    }

    if (nameHint !== '') {
      const hintScore = aliasSimilarity(nameHint, concept);
      score = Math.max(score, hintScore * 0.7);
    }

    if (sectionMatches(field.section, concept.sectionAffinity)) {
      score += 0.06;
    }

    if (field.labelSource === 'placeholder') {
      score *= 0.85;
    }

    score = clamp(score, 0, MAX_SCORE);
    if (score >= MIN_SCORE) {
      results.push({ concept: concept.concept, score, matchedBy: 'semantic' });
    }
  }

  return results.sort((left, right) => right.score - left.score).slice(0, 5);
}
