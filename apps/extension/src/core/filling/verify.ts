/**
 * 填写结果校验的归一化与比较。
 * 纯函数：页面侧与单测共用，不依赖 DOM。
 */

export function normalizeText(input: string): string {
  return input.normalize('NFKC').replace(/\s+/g, ' ').trim();
}

/** 只保留数字与开头的 +，用于手机号等带格式掩码的字段。 */
export function normalizeDigits(input: string): string {
  return normalizeText(input).replace(/[^\d+]/g, '');
}

/** 解析常见日期写法，统一为 YYYY-MM-DD；无法解析返回 null。 */
export function normalizeDate(input: string): string | null {
  const text = normalizeText(input)
    .replace(/[年月./]/g, '-')
    .replace(/日/g, '')
    .replace(/-+/g, '-')
    .replace(/-$/, '');
  const matched = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(text);
  if (matched === null) {
    return null;
  }
  const [, year, month, day] = matched;
  const mm = String(Number(month)).padStart(2, '0');
  const dd = String(Number(day ?? '1')).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

/** 去掉千分位与单位后转数字；不是纯数字则返回 null。 */
export function normalizeNumber(input: string): number | null {
  const text = normalizeText(input);
  if (text === '' || !/^[\d.,\s]+$/.test(text)) {
    return null;
  }
  const value = Number(text.replace(/,/g, ''));
  return Number.isFinite(value) ? value : null;
}

/**
 * 期望值与页面实际值是否等价。
 * 依次尝试：文本相等 → 日期 → 纯数字（手机号等）→ 数值。
 */
export function valuesEqual(expected: string, actual: string): boolean {
  const left = normalizeText(expected);
  const right = normalizeText(actual);
  if (left === right) {
    return true;
  }

  const leftDate = normalizeDate(left);
  const rightDate = normalizeDate(right);
  if (leftDate !== null && rightDate !== null) {
    return leftDate === rightDate;
  }

  const leftDigits = normalizeDigits(left);
  const rightDigits = normalizeDigits(right);
  if (leftDigits.length >= 6 && leftDigits === rightDigits) {
    return true;
  }

  const leftNumber = normalizeNumber(left);
  const rightNumber = normalizeNumber(right);
  if (leftNumber !== null && rightNumber !== null) {
    return leftNumber === rightNumber;
  }

  return false;
}

/** 多选集合比较（顺序无关）。 */
export function setsEqual(expected: string[], actual: string[]): boolean {
  if (expected.length !== actual.length) {
    return false;
  }
  const left = new Set(expected.map((item) => normalizeText(item)));
  const right = new Set(actual.map((item) => normalizeText(item)));
  if (left.size !== right.size) {
    return false;
  }
  for (const item of left) {
    if (!right.has(item)) {
      return false;
    }
  }
  return true;
}

/** 按控件类型把用户值整理成页面输入可接受的格式。 */
export function normalizeForInput(
  inputType: string,
  value: string,
): { value: string; truncated: boolean } {
  if (inputType === 'date') {
    const iso = normalizeDate(value);
    return { value: iso ?? value, truncated: false };
  }
  if (inputType === 'month') {
    const iso = normalizeDate(value);
    return { value: iso === null ? value : iso.slice(0, 7), truncated: false };
  }
  return { value, truncated: false };
}

export function truncateTo(
  value: string,
  maxLength: number | null,
): { value: string; truncated: boolean } {
  if (maxLength === null || maxLength <= 0 || value.length <= maxLength) {
    return { value, truncated: false };
  }
  return { value: value.slice(0, maxLength), truncated: true };
}
