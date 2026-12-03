const HIDDEN_ANCESTOR_SELECTOR = '[hidden],[aria-hidden="true"],[inert]';
const DANGEROUS_PATTERN =
  /(pass(word|wd)?|pwd|otp|sms.?code|verif(y|ication).?code|captcha|token|cvv|cvc|card.?number|bank.?account|密码|验证码|动态码|银行卡|信用卡|支付)/i;
const UNSUPPORTED_INPUT_TYPES = new Set([
  'hidden',
  'password',
  'file',
  'submit',
  'button',
  'reset',
  'image',
  'range',
  'color',
  'search',
]);

export function hasHiddenAncestor(element: HTMLElement): boolean {
  let current: Node | null = element;
  while (current !== null) {
    if (current instanceof HTMLElement && current.matches(HIDDEN_ANCESTOR_SELECTOR)) {
      return true;
    }
    if (current.parentNode !== null) {
      current = current.parentNode;
      continue;
    }
    const root = current.getRootNode();
    current = root instanceof ShadowRoot ? root.host : null;
  }
  return false;
}

export function isElementVisible(element: HTMLElement): boolean {
  if (!element.isConnected || hasHiddenAncestor(element)) {
    return false;
  }

  const view = element.ownerDocument.defaultView;
  const style = view?.getComputedStyle(element);
  if (style === undefined || style === null) {
    return false;
  }
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    style.visibility === 'collapse'
  ) {
    return false;
  }
  if (style.opacity !== '' && Number(style.opacity) === 0) {
    return false;
  }

  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return false;
  }

  return true;
}

export function isDisabled(element: HTMLElement): boolean {
  if (element.getAttribute('aria-disabled') === 'true') {
    return true;
  }
  if ('disabled' in element && (element as HTMLInputElement).disabled) {
    return true;
  }
  return element.closest('fieldset[disabled]') !== null;
}

export function isReadOnly(element: HTMLElement): boolean {
  if (element.getAttribute('aria-readonly') === 'true') {
    return true;
  }
  return 'readOnly' in element && (element as HTMLInputElement).readOnly;
}

export function isDangerousField(element: HTMLElement, label: string): boolean {
  if (element instanceof HTMLInputElement && element.type === 'password') {
    return true;
  }
  if (element.getAttribute('autocomplete') === 'one-time-code') {
    return true;
  }
  const fingerprint = [
    label,
    element.getAttribute('name') ?? '',
    element.id,
    element.getAttribute('placeholder') ?? '',
    element.getAttribute('autocomplete') ?? '',
    element.getAttribute('aria-label') ?? '',
  ].join(' ');
  return DANGEROUS_PATTERN.test(fingerprint);
}

export function isSupportedInput(element: HTMLElement): boolean {
  if (!(element instanceof HTMLInputElement)) {
    return true;
  }
  return !UNSUPPORTED_INPUT_TYPES.has(element.type);
}
