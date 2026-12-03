const ZERO_WIDTH = /[\u200b-\u200f\u202a-\u202e\ufeff]/g;

export function normalizeText(value: string | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  return value.normalize('NFKC').replace(ZERO_WIDTH, '').replace(/\s+/g, ' ').trim();
}

/** 去掉必填星号与「请输入」类提示前缀，用于匹配与展示。 */
export function cleanLabel(value: string): string {
  return normalizeText(value)
    .replace(/^[*＊\s]+/, '')
    .replace(/[*＊]+$/, '')
    .replace(/^(请输入|请填写|请选择|例如|如：|如:)\s*/, '')
    .trim();
}

export function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }
  return value.slice(0, maxLength - 1) + '…';
}

/** 把 name/id 之类的英文标识转成可读标签。 */
export function humanizeToken(value: string): string {
  return normalizeText(
    value
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' '),
  );
}

export function isLikelyRequiredMarker(text: string): boolean {
  return /[*＊]/.test(text) || /必填/.test(text);
}
