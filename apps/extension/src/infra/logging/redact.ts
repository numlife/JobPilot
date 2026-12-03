/**
 * 日志脱敏。所有对外输出的文本（日志、错误详情、历史摘要）都必须先经过这里。
 * 顺序很重要：先处理 18 位证件号，再处理手机号，避免子串误判。
 */
const ID_CARD_PATTERN = /(?<!\d)(\d{3})\d{13}(\d{2})(?!\d)/g;
const PHONE_PATTERN = /(?<!\d)(1[3-9]\d)\d{6}(\d{2})(?!\d)/g;
const EMAIL_PATTERN = /([A-Za-z0-9])[A-Za-z0-9._%+-]*(@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const BANK_CARD_PATTERN = /\b(\d{4})\s?\d{4}\s?\d{4}\s?(\d{4})\b/g;

export function redact(text: string): string {
  return text
    .replace(ID_CARD_PATTERN, '$1*************$2')
    .replace(PHONE_PATTERN, '$1******$2')
    .replace(EMAIL_PATTERN, '$1***$2')
    .replace(BANK_CARD_PATTERN, '**** **** **** $2');
}

/** 姓名只保留姓氏。用于历史记录与日志展示。 */
export function redactName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return '';
  }
  const first = Array.from(trimmed)[0] ?? '';
  return `${first}**`;
}
