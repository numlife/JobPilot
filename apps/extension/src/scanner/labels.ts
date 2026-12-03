import { cleanLabel, humanizeToken, isLikelyRequiredMarker, normalizeText, truncate } from './text';

export type LabelSource =
  | 'label-for'
  | 'label-wrap'
  | 'aria-labelledby'
  | 'aria-label'
  | 'placeholder'
  | 'nearby'
  | 'name-id'
  | 'fallback';

export interface LabelResult {
  label: string;
  source: LabelSource;
}

type RootNode = Document | ShadowRoot;

function rootOf(element: HTMLElement): RootNode {
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? root : element.ownerDocument;
}

function textOf(element: Element | null): string {
  return element === null ? '' : normalizeText(element.textContent);
}

function findByFor(root: RootNode, id: string): HTMLLabelElement | null {
  const labels = root.querySelectorAll<HTMLLabelElement>('label[for]');
  for (const label of labels) {
    if (label.htmlFor === id) {
      return label;
    }
  }
  return null;
}

function labelTextWithoutControl(label: HTMLLabelElement): string {
  const clone = label.cloneNode(true) as HTMLLabelElement;
  for (const control of clone.querySelectorAll('input, select, textarea, button')) {
    control.remove();
  }
  return cleanLabel(clone.textContent ?? '');
}

function fromAriaLabelledBy(element: HTMLElement): string {
  const ids = element.getAttribute('aria-labelledby');
  if (ids === null || ids.trim() === '') {
    return '';
  }
  const root = rootOf(element);
  return ids
    .split(/\s+/)
    .map((id) => textOf(root.getElementById(id)))
    .filter((text) => text !== '')
    .join(' ');
}

function fromNearby(element: HTMLElement): string {
  const previous = element.previousElementSibling;
  if (previous !== null && !previous.matches('input, select, textarea, button, script, style')) {
    const text = cleanLabel(previous.textContent ?? '');
    if (text !== '' && text.length <= 80) {
      return text;
    }
  }

  const cell = element.closest('td');
  if (cell !== null && cell.previousElementSibling !== null) {
    const text = cleanLabel(cell.previousElementSibling.textContent ?? '');
    if (text !== '') {
      return text;
    }
  }

  const term = element.closest('dd')?.previousElementSibling;
  if (term !== null && term !== undefined && term.tagName === 'DT') {
    return cleanLabel(term.textContent ?? '');
  }

  const parent = element.parentElement;
  if (parent !== null) {
    const firstText = Array.from(parent.childNodes)
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => cleanLabel(node.textContent ?? ''))
      .find((text) => text !== '');
    if (firstText !== undefined) {
      return firstText;
    }
  }

  return '';
}

export function resolveLabel(element: HTMLElement): LabelResult {
  const id = element.id;
  if (id !== '') {
    const label = findByFor(rootOf(element), id);
    if (label !== null) {
      const text = labelTextWithoutControl(label);
      if (text !== '') {
        return { label: text, source: 'label-for' };
      }
    }
  }

  const wrapping = element.closest('label');
  if (wrapping !== null) {
    const text = labelTextWithoutControl(wrapping);
    if (text !== '') {
      return { label: text, source: 'label-wrap' };
    }
  }

  const labelledBy = fromAriaLabelledBy(element);
  if (labelledBy !== '') {
    return { label: truncate(cleanLabel(labelledBy), 200), source: 'aria-labelledby' };
  }

  const ariaLabel = cleanLabel(element.getAttribute('aria-label') ?? '');
  if (ariaLabel !== '') {
    return { label: truncate(ariaLabel, 200), source: 'aria-label' };
  }

  const placeholder = cleanLabel(element.getAttribute('placeholder') ?? '');
  if (placeholder !== '') {
    return { label: truncate(placeholder, 200), source: 'placeholder' };
  }

  const nearby = fromNearby(element);
  if (nearby !== '') {
    return { label: truncate(nearby, 200), source: 'nearby' };
  }

  const token = humanizeToken(element.getAttribute('name') ?? element.id);
  if (token !== '') {
    return { label: truncate(token, 200), source: 'name-id' };
  }

  return { label: '未命名字段', source: 'fallback' };
}

export function resolveSection(element: HTMLElement): string | null {
  const fieldset = element.closest('fieldset');
  const legend = fieldset?.querySelector(':scope > legend');
  if (legend !== undefined && legend !== null) {
    const text = cleanLabel(legend.textContent ?? '');
    if (text !== '') {
      return truncate(text, 120);
    }
  }

  const group = element.closest('[role="group"], [role="radiogroup"]');
  if (group !== null) {
    const label = cleanLabel(
      group.getAttribute('aria-label') ?? fromAriaLabelledBy(group as HTMLElement),
    );
    if (label !== '') {
      return truncate(label, 120);
    }
  }

  const container = element.closest('section, article, form, [role="region"]');
  if (container !== null) {
    const headings = Array.from(
      container.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6, [role="heading"]'),
    );
    const preceding = headings.filter(
      (heading) =>
        (heading.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    );
    const nearest = preceding[preceding.length - 1] ?? headings[0];
    const text = cleanLabel(nearest?.textContent ?? '');
    if (text !== '') {
      return truncate(text, 120);
    }
  }

  return null;
}

export function resolveContext(element: HTMLElement): string | null {
  let current: HTMLElement | null = element.parentElement;
  for (let depth = 0; depth < 3 && current !== null; depth += 1) {
    const text = normalizeText(current.textContent);
    if (text.length >= 6 && text.length <= 400) {
      return truncate(text, 240);
    }
    current = current.parentElement;
  }
  return null;
}

export function isRequiredLabel(label: string): boolean {
  return isLikelyRequiredMarker(label);
}
