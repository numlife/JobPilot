import { controlOf, groupMembers, isGroupable } from './controls';
import { makeFieldId } from './field-id';
import { resolveLabel } from './labels';
import {
  isDangerousField,
  isDisabled,
  isElementVisible,
  isReadOnly,
  isSupportedInput,
} from './visibility';

export interface LocatedField {
  fieldId: string;
  element: HTMLElement;
  /** 同名 radio / checkbox 的全部成员；单控件为单元素数组。 */
  members: HTMLElement[];
  grouped: boolean;
}

const MAX_IFRAMES = 5;
const MAX_NODES = 20_000;
const MAX_FRAME_DEPTH = 3;

interface Candidate {
  element: HTMLElement;
  framePath: string;
}

function isCandidate(element: HTMLElement): boolean {
  return element.matches(
    'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="combobox"]',
  );
}

function collectCandidates(
  node: Node,
  framePath: string,
  depth: number,
  state: { count: number; frames: number },
  output: Candidate[],
): void {
  if (state.count >= MAX_NODES) {
    return;
  }
  state.count += 1;

  if (node instanceof HTMLElement) {
    if (node.matches('script, style, noscript, template, head')) {
      return;
    }
    if (isCandidate(node)) {
      output.push({ element: node, framePath });
    }

    if (node.shadowRoot !== null) {
      collectCandidates(node.shadowRoot, `${framePath}>shadow`, depth, state, output);
    }

    if (
      node instanceof HTMLIFrameElement &&
      depth < MAX_FRAME_DEPTH &&
      state.frames < MAX_IFRAMES
    ) {
      try {
        const document = node.contentDocument;
        if (document !== null) {
          state.frames += 1;
          collectCandidates(
            document.documentElement,
            `${framePath}>iframe${state.frames}`,
            depth + 1,
            state,
            output,
          );
        }
      } catch {
        // 跨域 iframe 不可访问。
      }
    }
  }

  for (const child of Array.from(node.childNodes)) {
    collectCandidates(child, framePath, depth, state, output);
  }
}

/** 与扫描器完全一致的可见性/安全过滤，保证 fieldId 生成顺序不变。 */
function isFillableCandidate(element: HTMLElement): boolean {
  if (isDangerousField(element, resolveLabel(element).label)) {
    return false;
  }
  if (!isSupportedInput(element) || controlOf(element) === null) {
    return false;
  }
  if (!isElementVisible(element) || isDisabled(element) || isReadOnly(element)) {
    return false;
  }
  return true;
}

/**
 * 在页面侧重建 fieldId → 元素 的索引。
 * 与扫描器共用 makeFieldId 与遍历顺序，因此只要 DOM 未变，ID 必然一致。
 */
export function locateFields(document: Document): Map<string, LocatedField> {
  const candidates: Candidate[] = [];
  collectCandidates(document.documentElement, 'top', 0, { count: 0, frames: 0 }, candidates);

  const located = new Map<string, LocatedField>();
  const processed = new Set<HTMLElement>();
  const usedIds = new Set<string>();

  for (const candidate of candidates) {
    const element = candidate.element;
    if (processed.has(element)) {
      continue;
    }
    if (!isFillableCandidate(element)) {
      continue;
    }

    if (isGroupable(element as HTMLInputElement)) {
      const typed = element as HTMLInputElement;
      const members = groupMembers(typed).filter(
        (member) =>
          isElementVisible(member) &&
          !isDisabled(member) &&
          !isDangerousField(member, resolveLabel(member).label),
      );
      const first = members[0];
      if (first === undefined || processed.has(first)) {
        continue;
      }
      for (const member of members) {
        processed.add(member);
      }

      const groupName = typed.getAttribute('name') ?? '';
      let fieldId = makeFieldId(candidate.framePath, first, `group:${groupName}`);
      let suffix = 1;
      while (usedIds.has(fieldId)) {
        fieldId = makeFieldId(candidate.framePath, first, `group:${groupName}:${suffix}`);
        suffix += 1;
      }
      usedIds.add(fieldId);
      located.set(fieldId, { fieldId, element: first, members, grouped: true });
      continue;
    }

    let fieldId = makeFieldId(candidate.framePath, element);
    let suffix = 1;
    while (usedIds.has(fieldId)) {
      fieldId = makeFieldId(candidate.framePath, element, String(suffix));
      suffix += 1;
    }
    usedIds.add(fieldId);
    located.set(fieldId, { fieldId, element, members: [element], grouped: false });
  }

  return located;
}
