import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  FieldDescriptorSchema,
  GenerateRequestSchema,
  MatchResponseSchema,
  SENSITIVE_PROFILE_PATHS,
} from '../src/index';

const validField = {
  fieldId: 'f_3k9x2a1b',
  label: '毕业院校',
  control: 'text',
  inputType: 'text',
  required: true,
  maxLength: 60,
  options: [],
  section: '教育经历',
  context: '请填写本科阶段就读学校全称',
  autocomplete: 'organization',
  constraints: { pattern: null, min: null, max: null },
  hasValue: false,
  index: 0,
} as const;

describe('FieldDescriptorSchema', () => {
  it('接受脱敏后的标准字段描述', () => {
    const parsed = FieldDescriptorSchema.safeParse(validField);
    expect(parsed.success).toBe(true);
  });

  it('拒绝携带 selector 的字段（防止 DOM 信息外发）', () => {
    const parsed = FieldDescriptorSchema.safeParse({
      ...validField,
      selector: '#education-form > input:nth-child(2)',
    });
    expect(parsed.success).toBe(false);
  });

  it('拒绝非法 fieldId', () => {
    const parsed = FieldDescriptorSchema.safeParse({ ...validField, fieldId: 'field-1' });
    expect(parsed.success).toBe(false);
  });

  it('拒绝未知控件类型', () => {
    const parsed = FieldDescriptorSchema.safeParse({ ...validField, control: 'rich-editor' });
    expect(parsed.success).toBe(false);
  });
});

describe('MatchResponseSchema', () => {
  const base = {
    model: 'qwen2.5:14b-instruct',
    provider: 'ollama',
    usage: { promptTokens: 100, completionTokens: 20 },
    degraded: false,
    traceId: 'trace-1',
  };

  it('接受只返回 evidenceId 的建议，不要求明文值', () => {
    const parsed = MatchResponseSchema.safeParse({
      ...base,
      matches: [
        {
          fieldId: 'f_3k9x2a1b',
          evidenceId: 'ev_a1b2c3',
          confidence: 0.92,
          reasonCode: 'EXACT_LABEL',
          alternates: [],
        },
      ],
      unmatched: [],
    });
    expect(parsed.success).toBe(true);
  });

  it('拒绝未知 reasonCode', () => {
    const parsed = MatchResponseSchema.safeParse({
      ...base,
      matches: [
        {
          fieldId: 'f_3k9x2a1b',
          evidenceId: 'ev_a1b2c3',
          confidence: 0.92,
          reasonCode: 'MODEL_GUESS',
          alternates: [],
        },
      ],
      unmatched: [],
    });
    expect(parsed.success).toBe(false);
  });

  it('拒绝越界置信度', () => {
    const parsed = MatchResponseSchema.safeParse({
      ...base,
      matches: [
        {
          fieldId: 'f_3k9x2a1b',
          evidenceId: 'ev_a1b2c3',
          confidence: 1.4,
          reasonCode: 'SEMANTIC',
          alternates: [],
        },
      ],
      unmatched: [],
    });
    expect(parsed.success).toBe(false);
  });
});

describe('GenerateRequestSchema', () => {
  it('至少需要一条证据，禁止无依据生成', () => {
    const parsed = GenerateRequestSchema.safeParse({
      task: 'self_evaluation',
      question: '请介绍你的项目经历',
      constraints: { maxChars: 300, language: 'zh-CN', tone: 'professional' },
      evidence: [],
      profileMeta: { degree: '硕士', major: '计算机科学与技术' },
    });
    expect(parsed.success).toBe(false);
  });
});

describe('JSON Schema 生成能力', () => {
  it('生成的 schema 为严格对象且包含必填字段', () => {
    const jsonSchema = z.toJSONSchema(FieldDescriptorSchema, { target: 'draft-2020-12' });
    expect(jsonSchema.type).toBe('object');
    expect(jsonSchema.additionalProperties).toBe(false);
    expect(jsonSchema.required).toContain('fieldId');
  });
});

describe('敏感字段登记', () => {
  it('手机号与证件号必须被标记为敏感字段', () => {
    expect(SENSITIVE_PROFILE_PATHS).toContain('/basics/phone');
    expect(SENSITIVE_PROFILE_PATHS).toContain('/basics/idNumber');
  });
});
