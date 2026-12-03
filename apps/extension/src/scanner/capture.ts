import type { CaptureResult } from '@/core/profile/capture';
import { groupMembers, hasValueOf, optionLabelOf } from './controls';
import { scanDocument } from './scanner';
import { isDangerousField, isElementVisible } from './visibility';
import { resolveLabel } from './labels';

function valueOf(element: HTMLElement): string {
  if (element instanceof HTMLSelectElement) {
    return Array.from(element.selectedOptions)
      .filter((option) => option.value !== '' && !option.disabled)
      .map((option) => option.label || option.textContent || option.value)
      .join('、');
  }
  if (element instanceof HTMLInputElement) {
    if (element.type === 'radio' || element.type === 'checkbox') {
      return groupMembers(element)
        .filter(
          (member) =>
            member.checked &&
            isElementVisible(member) &&
            !isDangerousField(member, resolveLabel(member).label),
        )
        .map(optionLabelOf)
        .join('、');
    }
    return element.value;
  }
  if (element instanceof HTMLTextAreaElement) return element.value;
  return hasValueOf(element) ? (element.textContent ?? '') : '';
}

/** 显式采集才读取值；普通字段扫描从不包含明文值。超限项跳过并提示，不截断事实。 */
export async function captureDocument(
  document: Document,
  waitForStability = true,
): Promise<CaptureResult> {
  const entries: CaptureResult['entries'] = [];
  let size = 0;
  let omitted = 0;
  const result = await scanDocument(document, {
    maxFields: 500,
    waitForStability,
    includeReadOnly: true,
    onField: (field, element) => {
      const value = valueOf(element).trim();
      if (value === '') return;
      if (value.length > 5000 || size + value.length > 100_000) {
        omitted += 1;
        return;
      }
      size += value.length;
      entries.push({ field, value });
    },
  });
  return { entries, summary: result.summary, omitted };
}
