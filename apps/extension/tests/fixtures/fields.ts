import type { FieldControl, FieldDescriptor } from '@jobpilot/shared';

/** 测试用字段构造器：只覆盖被测属性，其余取默认值。 */
export function field(
  label: string,
  overrides: Partial<Omit<FieldDescriptor, 'fieldId' | 'index' | 'label'>> & {
    index?: number;
    id?: string;
  } = {},
): FieldDescriptor {
  const { index = 0, id, ...rest } = overrides;
  return {
    fieldId: id ?? `f_test${String(index).padStart(4, '0')}`,
    label,
    control: (rest.control ?? 'text') as FieldControl,
    inputType: rest.inputType ?? 'text',
    required: rest.required ?? false,
    maxLength: rest.maxLength ?? null,
    options: rest.options ?? [],
    section: rest.section ?? null,
    context: rest.context ?? null,
    autocomplete: rest.autocomplete ?? null,
    constraints: rest.constraints ?? { pattern: null, min: null, max: null },
    hasValue: rest.hasValue ?? false,
    index,
    ...(rest.nameHint === undefined ? {} : { nameHint: rest.nameHint }),
    ...(rest.labelSource === undefined ? {} : { labelSource: rest.labelSource }),
  };
}
