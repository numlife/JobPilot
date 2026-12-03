import type { FieldDescriptor } from '@jobpilot/shared';
import { AUTOCOMPLETE_TO_CONCEPT, CONCEPTS } from './concepts';
import { clamp, compactText, jaccard, labelSignature, normalizeLabel, tokenize } from './normalize';
import type { ConceptDef, ConceptScore } from './types';

/**
 * Tier1 规则打分。分值严格对照 PROJECT_SPEC §8.2。
 * 同一概念多次命中取最高分，并记录 matchedBy 供解释。
 */

const SCORE_AUTOCOMPLETE = 0.98;
const SCORE_ALIAS_EXACT = 0.92;
const SCORE_NAME_TOKENS = 0.72;
const SCORE_PLACEHOLDER_CAP = 0.65;

function aliasList(concept: ConceptDef): string[] {
  return [...concept.aliases.zh, ...concept.aliases.en];
}

/** 精确命中：归一化后完全相等。 */
function exactAlias(concept: ConceptDef, label: string): string | null {
  const target = compactText(label);
  if (target === '') {
    return null;
  }
  for (const alias of aliasList(concept)) {
    if (compactText(alias) === target) {
      return alias;
    }
  }
  return null;
}

/** 包含命中：按长度比修正，短别名要求至少 2 字。 */
function containedAlias(
  concept: ConceptDef,
  label: string,
): { alias: string; score: number } | null {
  const target = normalizeLabel(label);
  if (target === '') {
    return null;
  }
  let best: { alias: string; score: number } | null = null;
  for (const alias of aliasList(concept)) {
    const normalized = normalizeLabel(alias);
    if (normalized.length < 2) {
      continue;
    }
    const contains = target.includes(normalized) || normalized.includes(target);
    if (!contains) {
      continue;
    }
    const ratio =
      Math.min(normalized.length, target.length) / Math.max(normalized.length, target.length);
    // 中文名词短语中心词在后：以别名结尾时更可能是目标字段。
    const suffixBonus = target.endsWith(normalized) ? 0.05 : 0;
    const score = clamp(0.6 + 0.18 * ratio + suffixBonus, 0, 0.86);
    if (best === null || score > best.score) {
      best = { alias, score };
    }
  }
  return best;
}

/** name/id 词元命中。 */
function nameTokenMatch(concept: ConceptDef, nameHint: string | undefined): number {
  if (nameHint === undefined || nameHint.trim() === '') {
    return 0;
  }
  const tokens = tokenize(nameHint);
  if (tokens.length === 0) {
    return 0;
  }
  let best = 0;
  for (const alias of aliasList(concept)) {
    const aliasTokens = tokenize(alias);
    if (aliasTokens.length === 0) {
      continue;
    }
    const score = jaccard(tokens, aliasTokens);
    if (score > best) {
      best = score;
    }
  }
  return best >= 0.6 ? SCORE_NAME_TOKENS * best : 0;
}

export function scoreTier1(
  field: FieldDescriptor,
  history?: ReadonlyMap<string, string>,
): ConceptScore[] {
  const scores = new Map<string, ConceptScore>();
  const record = (concept: string, score: number, matchedBy: string): void => {
    const current = scores.get(concept);
    if (current === undefined || score > current.score) {
      scores.set(concept, { concept, score, matchedBy });
    }
  };

  if (history !== undefined) {
    const learned = history.get(labelSignature(field.label, field.control));
    if (learned !== undefined) {
      record(learned, 0.97, 'history');
    }
  }

  const autocomplete = field.autocomplete?.trim().toLowerCase() ?? '';
  if (autocomplete !== '') {
    for (const concept of AUTOCOMPLETE_TO_CONCEPT.get(autocomplete) ?? []) {
      record(concept, SCORE_AUTOCOMPLETE, `autocomplete:${autocomplete}`);
    }
  }

  const placeholderOnly = field.labelSource === 'placeholder';
  for (const concept of CONCEPTS) {
    const exact = exactAlias(concept, field.label);
    if (exact !== null) {
      record(
        concept.concept,
        placeholderOnly ? SCORE_PLACEHOLDER_CAP : SCORE_ALIAS_EXACT,
        placeholderOnly ? `placeholder:${exact}` : `alias:${exact}`,
      );
      continue;
    }

    const contained = containedAlias(concept, field.label);
    if (contained !== null) {
      record(
        concept.concept,
        placeholderOnly ? Math.min(contained.score, 0.6) : contained.score,
        `alias-contains:${contained.alias}`,
      );
      continue;
    }

    const nameScore = nameTokenMatch(concept, field.nameHint);
    if (nameScore > 0) {
      record(concept.concept, nameScore, 'name-token');
    }
  }

  return [...scores.values()].sort((left, right) => right.score - left.score).slice(0, 5);
}
