import type { FieldOption } from '@jobpilot/shared';
import { clamp, diceCoefficient, normalizeLabel } from './normalize';

/** 枚举值的常见等价写法，用于下拉/单选选项对齐。 */
const VALUE_EQUIVALENTS: ReadonlyArray<readonly [string, string[]]> = [
  ['男', ['男性', 'male', 'm']],
  ['女', ['女性', 'female', 'f']],
  ['本科', ['学士', '大学本科', 'bachelor']],
  ['硕士', ['研究生', '硕士研究生', 'master']],
  ['博士', ['博士研究生', 'phd', 'doctor']],
  ['大专', ['专科', '高职', 'associate']],
  ['全职', ['正式', 'full time', 'fulltime']],
  ['实习', ['实习生', 'intern', 'internship']],
  ['校招', ['校园招聘', '应届生', 'campus']],
  ['社招', ['社会招聘', '社会招聘', 'experienced']],
  ['是', ['接受', '同意', 'yes', 'true', '可接受']],
  ['否', ['不接受', '不同意', 'no', 'false', '不可']],
];

function variants(value: string): string[] {
  const normalized = normalizeLabel(value);
  const extra: string[] = [];
  for (const [canonical, aliases] of VALUE_EQUIVALENTS) {
    if (
      normalized === normalizeLabel(canonical) ||
      aliases.some((a) => normalizeLabel(a) === normalized)
    ) {
      extra.push(normalizeLabel(canonical));
      for (const alias of aliases) {
        extra.push(normalizeLabel(alias));
      }
    }
  }
  return [normalized, ...extra];
}

export interface OptionMatch {
  value: string;
  label: string;
  score: number;
}

/**
 * 把资料值对齐到页面选项。
 * 页面选项是唯一可信来源：宁可返回 null 也不写入不存在的值。
 */
export function matchOption(display: string, options: FieldOption[]): OptionMatch | null {
  const wanted = variants(display);
  if (wanted.length === 0 || options.length === 0) {
    return null;
  }

  let best: OptionMatch | null = null;
  for (const option of options) {
    const candidateLabel = normalizeLabel(option.label);
    const candidateValue = normalizeLabel(option.value);
    let score = 0;

    for (const target of wanted) {
      if (target === '') {
        continue;
      }
      if (target === candidateLabel || target === candidateValue) {
        score = Math.max(score, 1);
        continue;
      }
      const contains =
        candidateLabel.includes(target) ||
        target.includes(candidateLabel) ||
        candidateValue.includes(target);
      if (contains && Math.min(target.length, candidateLabel.length) >= 2) {
        score = Math.max(score, 0.85);
        continue;
      }
      const dice = Math.max(
        diceCoefficient(target, candidateLabel),
        diceCoefficient(target, candidateValue),
      );
      if (dice >= 0.5) {
        score = Math.max(score, clamp(dice, 0, 0.9));
      }
    }

    if (score > 0 && (best === null || score > best.score)) {
      best = { value: option.value, label: option.label, score };
    }
  }

  return best;
}
