import type { BeforeState, FillAction, FillReason } from '@/core/filling/schema';
import {
  normalizeForInput,
  normalizeText,
  setsEqual,
  truncateTo,
  valuesEqual,
} from '@/core/filling/verify';
import { optionLabelOf } from '@/scanner/controls';
import type { LocatedField } from '@/scanner/locate';

export interface FillOutcome {
  state: 'ok' | 'unsupported' | 'failed';
  reason: FillReason | null;
  truncated: boolean;
  strategy: string;
  /** 写入后等待组件稳定再校验。 */
  settleMs: number;
  /** 实际写入的期望值（可能被截断）。 */
  expected: string;
}

type ValueElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type TextValueElement = HTMLInputElement | HTMLTextAreaElement;

interface TrackedElement extends HTMLElement {
  _valueTracker?: { setValue?: (value: string) => void };
}

/** 取原型链上的原生 value setter，绕过 React 在实例上安装的受控 setter。 */
function nativeValueSetter(element: ValueElement): ((value: string) => void) | null {
  let proto: object | null = Object.getPrototypeOf(element);
  while (proto !== null) {
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor?.set !== undefined) {
      const setter = descriptor.set;
      return (value: string) => setter.call(element, value);
    }
    proto = Object.getPrototypeOf(proto);
  }
  return null;
}

function nativeCheckedSetter(element: HTMLInputElement): ((value: boolean) => void) | null {
  let proto: object | null = Object.getPrototypeOf(element);
  while (proto !== null) {
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'checked');
    if (descriptor?.set !== undefined) {
      const setter = descriptor.set;
      return (value: boolean) => setter.call(element, value);
    }
    proto = Object.getPrototypeOf(proto);
  }
  return null;
}

function fireInput(element: HTMLElement, value: string): void {
  element.dispatchEvent(
    new InputEvent('input', {
      bubbles: true,
      composed: true,
      data: value,
      inputType: 'insertText',
    }),
  );
  element.dispatchEvent(new Event('change', { bubbles: true }));
}

function rememberTracker(element: HTMLElement, previous: string): void {
  const tracker = (element as TrackedElement)._valueTracker;
  tracker?.setValue?.(previous);
}

function setTextValue(element: ValueElement, next: string): boolean {
  const setter = nativeValueSetter(element);
  if (setter === null) {
    return false;
  }
  const previous = element.value;
  element.focus();
  setter(next);
  rememberTracker(element, previous);
  fireInput(element, next);
  element.blur();
  return true;
}

function fillTextLike(
  element: TextValueElement,
  action: FillAction,
  inputType: string,
): FillOutcome {
  const raw = action.values[0] ?? '';
  const normalized = normalizeForInput(inputType, raw);
  const limited = truncateTo(normalized.value, element.maxLength > 0 ? element.maxLength : null);
  if (!setTextValue(element, limited.value)) {
    return {
      state: 'failed',
      reason: 'SETTER_FAILED',
      truncated: false,
      strategy: 'native-setter',
      settleMs: 0,
      expected: limited.value,
    };
  }
  return {
    state: 'ok',
    reason: limited.truncated ? 'MAX_LENGTH_TRUNCATED' : null,
    truncated: limited.truncated,
    strategy: 'native-setter',
    settleMs: 0,
    expected: limited.value,
  };
}

function optionMatches(element: HTMLOptionElement, action: FillAction): boolean {
  const value = element.value;
  const label = element.textContent ?? '';
  if (action.values.includes(value)) {
    return true;
  }
  if (valuesEqual(action.display, label)) {
    return true;
  }
  const target = normalizeText(action.display);
  const normalizedLabel = normalizeText(label);
  return target !== '' && normalizedLabel !== '' && normalizedLabel.includes(target);
}

function fillSelect(element: HTMLSelectElement, action: FillAction): FillOutcome {
  const options = Array.from(element.options);
  const option = options.find((item) => optionMatches(item, action));
  if (option === undefined) {
    return {
      state: 'failed',
      reason: 'OPTION_NOT_FOUND',
      truncated: false,
      strategy: 'select',
      settleMs: 0,
      expected: action.display,
    };
  }
  const setter = nativeValueSetter(element);
  if (setter === null) {
    return {
      state: 'failed',
      reason: 'SETTER_FAILED',
      truncated: false,
      strategy: 'select',
      settleMs: 0,
      expected: action.display,
    };
  }
  const previous = element.value;
  setter(option.value);
  rememberTracker(element, previous);
  fireInput(element, option.value);
  return {
    state: 'ok',
    reason: null,
    truncated: false,
    strategy: 'select',
    settleMs: 0,
    expected: action.display,
  };
}

function memberMatches(member: HTMLInputElement, action: FillAction): boolean {
  if (action.values.includes(member.value)) {
    return true;
  }
  return valuesEqual(action.display, optionLabelOf(member));
}

function setChecked(member: HTMLInputElement, checked: boolean): boolean {
  if (member.checked === checked) {
    return true;
  }
  const setter = nativeCheckedSetter(member);
  if (setter !== null) {
    setter(checked);
    fireInput(member, member.value);
    return true;
  }
  member.click();
  return member.checked === checked;
}

function fillRadio(located: LocatedField, action: FillAction): FillOutcome {
  const members = located.members.filter(
    (member): member is HTMLInputElement => member instanceof HTMLInputElement,
  );
  const target = members.find((member) => memberMatches(member, action));
  if (target === undefined) {
    return {
      state: 'failed',
      reason: 'OPTION_NOT_FOUND',
      truncated: false,
      strategy: 'radio',
      settleMs: 0,
      expected: action.display,
    };
  }
  for (const member of members) {
    setChecked(member, member === target);
  }
  return {
    state: 'ok',
    reason: null,
    truncated: false,
    strategy: 'radio',
    settleMs: 0,
    expected: action.display,
  };
}

function fillCheckbox(located: LocatedField, action: FillAction): FillOutcome {
  const members = located.members.filter(
    (member): member is HTMLInputElement => member instanceof HTMLInputElement,
  );
  const wanted = new Set(action.values.map((value) => normalizeText(value)));
  for (const member of members) {
    const shouldCheck =
      wanted.has(normalizeText(member.value)) || valuesEqual(action.display, optionLabelOf(member));
    setChecked(member, shouldCheck);
  }
  return {
    state: 'ok',
    reason: null,
    truncated: false,
    strategy: 'checkbox',
    settleMs: 0,
    expected: action.display,
  };
}

function fillContentEditable(element: HTMLElement, action: FillAction): FillOutcome {
  const text = action.values[0] ?? '';
  element.focus();
  const document = element.ownerDocument;
  const selection = document.getSelection();
  const range = document.createRange();
  range.selectNodeContents(element);
  selection?.removeAllRanges();
  selection?.addRange(range);

  let inserted = false;
  try {
    inserted = document.execCommand('insertText', false, text);
  } catch {
    inserted = false;
  }
  if (!inserted || normalizeText(element.innerText) === '') {
    element.textContent = text;
  }
  fireInput(element, text);
  element.blur();

  return {
    state: 'ok',
    reason: null,
    truncated: false,
    strategy: 'contenteditable',
    settleMs: 0,
    expected: text,
  };
}

const OPTION_SELECTOR = [
  '[role="option"]',
  'li[role="option"]',
  '.ant-select-item-option',
  '.el-select-dropdown__item',
  '.option',
  '[data-value]',
].join(', ');

function findVisibleOption(root: ParentNode, display: string): HTMLElement | null {
  const target = normalizeText(display);
  if (target === '') {
    return null;
  }
  const candidates = Array.from(root.querySelectorAll<HTMLElement>(OPTION_SELECTOR));
  for (const candidate of candidates) {
    const text = normalizeText(candidate.textContent ?? '');
    if (text === '') {
      continue;
    }
    const rect = candidate.getBoundingClientRect();
    const visible =
      (candidate.getClientRects().length > 0 || rect.height > 0) &&
      candidate.getAttribute('aria-hidden') !== 'true';
    if (!visible) {
      continue;
    }
    if (text === target || text.includes(target) || target.includes(text)) {
      return candidate;
    }
  }
  return null;
}

async function waitForOption(
  trigger: HTMLElement,
  display: string,
  timeoutMs: number,
): Promise<HTMLElement | null> {
  const controls = trigger.getAttribute('aria-controls');
  const document = trigger.ownerDocument;
  const rootOfTrigger = trigger.getRootNode();
  const scope: ParentNode =
    controls === null ? document : (document.getElementById(controls) ?? document);

  let elapsed = 0;
  while (elapsed < timeoutMs) {
    const found =
      findVisibleOption(scope, display) ??
      findVisibleOption(document, display) ??
      (rootOfTrigger instanceof ShadowRoot ? findVisibleOption(rootOfTrigger, display) : null);
    if (found !== null) {
      return found;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
    elapsed += 50;
  }
  return null;
}

async function fillCustomSelect(element: HTMLElement, action: FillAction): Promise<FillOutcome> {
  element.focus();
  element.click();
  const option = await waitForOption(element, action.display, 600);
  if (option === null) {
    return {
      state: 'unsupported',
      reason: 'CUSTOM_SELECT_FAILED',
      truncated: false,
      strategy: 'custom-select',
      settleMs: 0,
      expected: action.display,
    };
  }
  option.click();
  return {
    state: 'ok',
    reason: null,
    truncated: false,
    strategy: 'custom-select',
    settleMs: 150,
    expected: action.display,
  };
}

/** 按元素真实类型选择策略，不信任调用方给的 control。 */
export async function fillLocated(located: LocatedField, action: FillAction): Promise<FillOutcome> {
  const element = located.element;

  if (element instanceof HTMLSelectElement) {
    return fillSelect(element, action);
  }
  if (element instanceof HTMLInputElement) {
    if (element.type === 'radio') {
      return fillRadio(located, action);
    }
    if (element.type === 'checkbox') {
      return fillCheckbox(located, action);
    }
    return fillTextLike(element, action, element.type);
  }
  if (element instanceof HTMLTextAreaElement) {
    return fillTextLike(element, action, 'textarea');
  }
  if (element.getAttribute('contenteditable') !== null) {
    return fillContentEditable(element, action);
  }
  if (element.getAttribute('role') === 'combobox') {
    return fillCustomSelect(element, action);
  }
  return {
    state: 'unsupported',
    reason: 'UNSUPPORTED_CONTROL',
    truncated: false,
    strategy: 'none',
    settleMs: 0,
    expected: action.display,
  };
}

function checkedValues(located: LocatedField): string[] {
  return located.members
    .filter((member): member is HTMLInputElement => member instanceof HTMLInputElement)
    .filter((member) => member.checked)
    .map((member) => member.value);
}

/** 读取页面当前值，用于校验与结果回显。 */
export function readActual(located: LocatedField): string {
  const element = located.element;
  if (element instanceof HTMLSelectElement) {
    return element.selectedOptions[0]?.textContent ?? element.value;
  }
  if (element instanceof HTMLInputElement) {
    if (element.type === 'radio' || element.type === 'checkbox') {
      return checkedValues(located).join('、');
    }
    return element.value;
  }
  if (element instanceof HTMLTextAreaElement) {
    return element.value;
  }
  if (element.getAttribute('role') === 'combobox') {
    return normalizeText(element.textContent ?? '');
  }
  return normalizeText(element.innerText ?? element.textContent ?? '');
}

export interface VerifyOutcome {
  verified: boolean;
  actual: string;
}

export function verifyLocated(
  located: LocatedField,
  action: FillAction,
  expected: string,
): VerifyOutcome {
  const actual = readActual(located);
  const element = located.element;

  if (
    element instanceof HTMLInputElement &&
    (element.type === 'radio' || element.type === 'checkbox')
  ) {
    return { verified: setsEqual(action.values, checkedValues(located)), actual };
  }
  if (element instanceof HTMLSelectElement) {
    return {
      verified: valuesEqual(expected, actual) || valuesEqual(action.values[0] ?? '', element.value),
      actual,
    };
  }
  if (element.getAttribute('role') === 'combobox') {
    const parts = expected
      .split(/[、,，/]/)
      .map((part) => part.trim())
      .filter((part) => part !== '');
    return {
      verified: valuesEqual(expected, actual) || parts.some((part) => valuesEqual(part, actual)),
      actual,
    };
  }
  return { verified: valuesEqual(expected, actual), actual };
}

/** 记录填写前的值，供撤销使用。 */
export function captureBefore(located: LocatedField): BeforeState {
  const element = located.element;
  if (
    element instanceof HTMLInputElement &&
    (element.type === 'radio' || element.type === 'checkbox')
  ) {
    if (located.grouped) {
      return { kind: 'checked', value: JSON.stringify(checkedValues(located)) };
    }
    return { kind: 'checked', value: String(element.checked) };
  }
  if (element instanceof HTMLSelectElement) {
    return { kind: 'value', value: element.value };
  }
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
    return { kind: 'value', value: element.value };
  }
  return { kind: 'text', value: element.textContent ?? '' };
}

/** 撤销：按控件类型恢复原值，返回是否成功。 */
export function restoreLocated(located: LocatedField, before: BeforeState): boolean {
  const element = located.element;

  if (before.kind === 'checked') {
    if (!(element instanceof HTMLInputElement)) {
      return false;
    }
    if (located.grouped) {
      let values: string[] = [];
      try {
        const parsed: unknown = JSON.parse(before.value);
        if (Array.isArray(parsed)) {
          values = parsed.filter((item): item is string => typeof item === 'string');
        }
      } catch {
        return false;
      }
      for (const member of located.members) {
        if (member instanceof HTMLInputElement) {
          setChecked(member, values.includes(member.value));
        }
      }
      return true;
    }
    return setChecked(element, before.value === 'true');
  }

  if (before.kind === 'value') {
    if (element instanceof HTMLSelectElement) {
      const setter = nativeValueSetter(element);
      if (setter === null) {
        return false;
      }
      setter(before.value);
      fireInput(element, before.value);
      return true;
    }
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      return setTextValue(element, before.value);
    }
    return false;
  }

  if (element.getAttribute('role') === 'combobox') {
    return false;
  }
  element.focus();
  element.textContent = before.value;
  fireInput(element, before.value);
  element.blur();
  return true;
}
