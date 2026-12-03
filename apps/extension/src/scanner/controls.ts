import type { FieldControl, FieldConstraints, FieldOption } from '@jobpilot/shared';
import { cleanLabel, humanizeToken, normalizeText } from './text';
import { isRequiredLabel, resolveLabel } from './labels';

const DATE_INPUT_TYPES = new Set(['date', 'month', 'week', 'time', 'datetime-local']);
const TEXT_INPUT_TYPES = new Set(['text', 'email', 'tel', 'url', 'number']);

export interface ControlInfo {
  control: FieldControl;
  inputType: string | undefined;
}

export function controlOf(element: HTMLElement): ControlInfo | null {
  if (element instanceof HTMLInputElement) {
    if (TEXT_INPUT_TYPES.has(element.type)) {
      return { control: 'text', inputType: element.type };
    }
    if (DATE_INPUT_TYPES.has(element.type)) {
      return { control: 'date', inputType: element.type };
    }
    if (element.type === 'radio') {
      return { control: 'radio', inputType: 'radio' };
    }
    if (element.type === 'checkbox') {
      return { control: 'checkbox', inputType: 'checkbox' };
    }
    return null;
  }

  if (element instanceof HTMLTextAreaElement) {
    return { control: 'textarea', inputType: undefined };
  }

  if (element instanceof HTMLSelectElement) {
    return { control: 'select', inputType: undefined };
  }

  if (element.isContentEditable && !element.matches('body, html')) {
    return { control: 'contenteditable', inputType: undefined };
  }

  if (element.getAttribute('role') === 'combobox') {
    return { control: 'custom-select', inputType: undefined };
  }

  return null;
}

export function isGroupable(element: HTMLElement): boolean {
  return (
    element instanceof HTMLInputElement &&
    (element.type === 'radio' || element.type === 'checkbox') &&
    (element.getAttribute('name') ?? '') !== ''
  );
}

export function groupMembers(element: HTMLInputElement): HTMLInputElement[] {
  const name = element.getAttribute('name') ?? '';
  if (name === '') {
    return [element];
  }
  const root = element.getRootNode();
  const scope: ParentNode =
    element.form ??
    (root instanceof Document || root instanceof ShadowRoot ? root : element.ownerDocument);
  const candidates = scope.querySelectorAll<HTMLInputElement>(`input[type="${element.type}"]`);
  return Array.from(candidates).filter(
    (candidate) => candidate.getAttribute('name') === name && candidate.form === element.form,
  );
}

export function optionsOfSelect(select: HTMLSelectElement): FieldOption[] {
  return Array.from(select.options)
    .slice(0, 200)
    .map((option) => ({
      value: option.value,
      label: normalizeText(option.label || option.textContent || option.value),
    }));
}

export function optionLabelOf(element: HTMLInputElement): string {
  const resolved = resolveLabel(element);
  if (resolved.source === 'name-id' || resolved.source === 'fallback') {
    return cleanLabel(element.value) || humanizeToken(element.value);
  }
  return resolved.label;
}

export function optionsOfGroup(members: HTMLInputElement[]): FieldOption[] {
  const seen = new Set<string>();
  const options: FieldOption[] = [];
  for (const member of members) {
    const value = member.value;
    if (seen.has(value)) {
      continue;
    }
    seen.add(value);
    options.push({ value, label: optionLabelOf(member) });
  }
  return options.slice(0, 200);
}

export function isRequired(element: HTMLElement, label: string): boolean {
  if ('required' in element && (element as HTMLInputElement).required) {
    return true;
  }
  if (element.getAttribute('aria-required') === 'true') {
    return true;
  }
  return isRequiredLabel(label);
}

export function maxLengthOf(element: HTMLElement): number | null {
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    return element.maxLength > 0 ? element.maxLength : null;
  }
  return null;
}

export function constraintsOf(element: HTMLElement): FieldConstraints {
  const pattern = element.getAttribute('pattern');
  const min = element.getAttribute('min');
  const max = element.getAttribute('max');
  const isNumeric =
    element instanceof HTMLInputElement && (element.type === 'number' || element.type === 'range');

  return {
    pattern: pattern === null || pattern === '' ? null : pattern.slice(0, 500),
    min: isNumeric && min !== null && Number.isFinite(Number(min)) ? Number(min) : null,
    max: isNumeric && max !== null && Number.isFinite(Number(max)) ? Number(max) : null,
  };
}

export function hasValueOf(element: HTMLElement): boolean {
  if (element instanceof HTMLInputElement) {
    if (element.type === 'checkbox' || element.type === 'radio') {
      return element.checked;
    }
    return element.value.trim() !== '';
  }
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) {
    return element.value.trim() !== '';
  }
  const text = normalizeText(element.textContent);
  if (element.getAttribute('role') === 'combobox') {
    const placeholder =
      element.getAttribute('data-placeholder') ?? element.getAttribute('placeholder') ?? '';
    if (
      text === '' ||
      text === normalizeText(placeholder) ||
      /^(请选择|select|choose)/i.test(text)
    ) {
      return false;
    }
    return true;
  }
  return text !== '';
}

export function autocompleteOf(element: HTMLElement): string | null {
  const value = element.getAttribute('autocomplete');
  if (value === null || value.trim() === '' || value === 'off') {
    return null;
  }
  return value.trim().slice(0, 60);
}
