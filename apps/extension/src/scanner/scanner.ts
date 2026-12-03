import { collectCandidates, waitForStableDom, type Candidate } from './scanner-tree';
import type { FieldDescriptor, FieldLabelSource, FieldOption, ScanResult } from '@jobpilot/shared';
import {
  autocompleteOf,
  constraintsOf,
  controlOf,
  groupMembers,
  hasValueOf,
  isGroupable,
  isRequired,
  maxLengthOf,
  optionLabelOf,
  optionsOfGroup,
  optionsOfSelect,
} from './controls';
import { makeFieldId } from './field-id';
import { resolveContext, resolveLabel, resolveSection } from './labels';
import {
  isDangerousField,
  isDisabled,
  isElementVisible,
  isReadOnly,
  isSupportedInput,
} from './visibility';
import { cleanLabel, humanizeToken, truncate } from './text';

const LABEL_SOURCE_MAP: Record<string, FieldLabelSource> = {
  'label-for': 'label',
  'label-wrap': 'label',
  'aria-labelledby': 'aria',
  'aria-label': 'aria',
  placeholder: 'placeholder',
  nearby: 'nearby',
  'name-id': 'name',
  fallback: 'fallback',
};

/**
 * name/id 分词后的提示串，用于 Tier1 词元匹配。
 * id 若是框架生成的随机串（含 `:`、超过 40 字符、纯十六进制）则忽略。
 */
function nameHintOf(element: HTMLElement): string | undefined {
  const name = humanizeToken(element.getAttribute('name') ?? '');
  if (name !== '') {
    return truncate(name, 80);
  }
  const id = element.id.trim();
  if (id === '' || id.length > 40 || id.includes(':') || /^[0-9a-f-]{16,}$/i.test(id)) {
    return undefined;
  }
  const hint = humanizeToken(id);
  return hint === '' ? undefined : truncate(hint, 80);
}

function descriptorHints(
  element: HTMLElement,
  source: string,
): Pick<FieldDescriptor, 'nameHint' | 'labelSource'> {
  const hint = nameHintOf(element);
  return {
    ...(hint === undefined ? {} : { nameHint: hint }),
    labelSource: LABEL_SOURCE_MAP[source] ?? 'fallback',
  };
}

function groupLabel(element: HTMLInputElement): string {
  const group = element.closest('fieldset, [role="radiogroup"], [role="group"]');
  if (group !== null) {
    const ariaLabel = cleanLabel(group.getAttribute('aria-label') ?? '');
    if (ariaLabel !== '') {
      return truncate(ariaLabel, 200);
    }
    const legend = group.querySelector('legend');
    const legendText = cleanLabel(legend?.textContent ?? '');
    if (legendText !== '') {
      return truncate(legendText, 200);
    }
    const labelledBy = group.getAttribute('aria-labelledby');
    if (labelledBy !== null) {
      const root = group.getRootNode() as Document | ShadowRoot;
      const text = labelledBy
        .split(/\s+/)
        .map((id) => cleanLabel(root.getElementById(id)?.textContent ?? ''))
        .filter((value) => value !== '')
        .join(' ');
      if (text !== '') {
        return truncate(text, 200);
      }
    }
  }

  const token = humanizeToken(element.getAttribute('name') ?? '');
  return token === '' ? '选项组' : truncate(token, 200);
}

export async function scanDocument(
  document: Document,
  options: {
    maxFields?: number;
    waitForStability?: boolean;
    includeReadOnly?: boolean;
    onField?: (field: FieldDescriptor, element: HTMLElement) => void;
  } = {},
): Promise<ScanResult> {
  const startedAt = performance.now();
  if (options.waitForStability !== false) {
    await waitForStableDom(document);
  }

  const candidates: Candidate[] = [];
  collectCandidates(document.documentElement, 'top', 0, { count: 0, frames: 0 }, candidates);

  const maxFields = options.maxFields ?? 800;
  const fields: FieldDescriptor[] = [];
  const processed = new Set<HTMLElement>();
  const usedIds = new Set<string>();
  let skippedHidden = 0;
  let skippedDangerous = 0;
  let skippedUnsupported = 0;
  let truncated = false;

  for (const candidate of candidates) {
    if (fields.length >= maxFields) {
      truncated = true;
      break;
    }
    if (processed.has(candidate.element)) {
      continue;
    }

    const element = candidate.element;
    const labelResult = resolveLabel(element);

    if (isDangerousField(element, labelResult.label)) {
      skippedDangerous += 1;
      continue;
    }
    if (!isSupportedInput(element)) {
      skippedUnsupported += 1;
      continue;
    }
    if (
      !isElementVisible(element) ||
      (!options.includeReadOnly && (isDisabled(element) || isReadOnly(element)))
    ) {
      skippedHidden += 1;
      continue;
    }

    const control = controlOf(element);
    if (control === null) {
      skippedUnsupported += 1;
      continue;
    }

    let descriptor: FieldDescriptor;

    if (isGroupable(element as HTMLInputElement)) {
      const typed = element as HTMLInputElement;
      const members = groupMembers(typed).filter((member) => {
        if (isDangerousField(member, resolveLabel(member).label) || !isElementVisible(member)) {
          return false;
        }
        return options.includeReadOnly === true || !isDisabled(member);
      });
      const first = members[0];
      if (first === undefined) {
        continue;
      }
      if (processed.has(first)) {
        continue;
      }
      for (const member of members) {
        processed.add(member);
      }

      const groupName = typed.getAttribute('name') ?? '';
      const groupOptions: FieldOption[] =
        members.length > 1
          ? optionsOfGroup(members)
          : [{ value: typed.value, label: optionLabelOf(typed) }];

      let fieldId = makeFieldId(candidate.framePath, first, `group:${groupName}`);
      let suffix = 1;
      while (usedIds.has(fieldId)) {
        fieldId = makeFieldId(candidate.framePath, first, `group:${groupName}:${suffix}`);
        suffix += 1;
      }
      usedIds.add(fieldId);

      descriptor = {
        fieldId,
        label: truncate(groupLabel(first), 200),
        control: control.control,
        ...(control.inputType === undefined ? {} : { inputType: control.inputType }),
        ...descriptorHints(first, resolveLabel(first).source),
        required: members.some((member) => isRequired(member, groupLabel(first))),
        maxLength: null,
        options: groupOptions,
        section: resolveSection(first),
        context: resolveContext(first),
        autocomplete: autocompleteOf(first),
        constraints: constraintsOf(first),
        hasValue: members.some((member) => hasValueOf(member)),
        index: fields.length,
      };
      fields.push(descriptor);
      options.onField?.(descriptor, first);
      continue;
    }

    const typed = element as HTMLInputElement;
    let fieldId = makeFieldId(candidate.framePath, element);
    let suffix = 1;
    while (usedIds.has(fieldId)) {
      fieldId = makeFieldId(candidate.framePath, element, String(suffix));
      suffix += 1;
    }
    usedIds.add(fieldId);

    descriptor = {
      fieldId,
      label: truncate(labelResult.label === '' ? '未命名字段' : labelResult.label, 200),
      control: control.control,
      ...(control.inputType === undefined ? {} : { inputType: control.inputType }),
      ...descriptorHints(element, labelResult.source),
      required: isRequired(element, labelResult.label),
      maxLength: maxLengthOf(element),
      options: element instanceof HTMLSelectElement ? optionsOfSelect(element) : [],
      section: resolveSection(element),
      context: resolveContext(element),
      autocomplete: autocompleteOf(element),
      constraints: constraintsOf(element),
      hasValue: hasValueOf(typed),
      index: fields.length,
    };
    fields.push(descriptor);
    options.onField?.(descriptor, element);
  }

  return {
    fields,
    summary: {
      total: candidates.length,
      fillable: fields.length,
      skippedHidden,
      skippedDangerous,
      skippedUnsupported,
      durationMs: Math.round(performance.now() - startedAt),
      truncated,
    },
  };
}

/** 供测试与调试：不等待 DOM 稳定，直接扫描当前文档。 */
export async function scanDocumentNow(document: Document): Promise<ScanResult> {
  return scanDocument(document, { waitForStability: false });
}
