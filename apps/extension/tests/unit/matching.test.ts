import { describe, expect, it } from 'vitest';
import { normalizeLabel, editDistance, diceCoefficient, tokenize } from '@/core/matching/normalize';
import { matchFieldsLocally } from '@/core/matching/pipeline';
import { scoreTier1 } from '@/core/matching/tier1';
import { scoreTier2 } from '@/core/matching/tier2';
import { matchOption } from '@/core/matching/options';
import { buildEvidenceIndex, evidenceForConcept, toEvidenceItem } from '@/core/matching/evidence';
import { CONCEPTS } from '@/core/matching/concepts';
import { LABELED_FIELDS } from '../fixtures/labeled-fields';
import { sampleProfileBundle } from '../fixtures/profile';
import { field } from '../fixtures/fields';

describe('normalizeLabel', () => {
  const cases: Array<[string, string]> = [
    ['姓名', '姓名'],
    ['  姓名  ', '姓名'],
    ['姓名*', '姓名'],
    ['姓名（必填）', '姓名'],
    ['请输入姓名', '姓名'],
    ['请输入您的手机号码：', '手机'],
    ['请选择性别', '性别'],
    ['Ｅｍａｉｌ', 'email'],
    ['E-Mail', 'e mail'],
    ['毕业院校', '学校'],
    ['所学专业', '专业'],
    ['最高学历', '学历'],
    ['出生年月', '生日'],
    ['身份证号码', '身份证'],
    ['现居住地', '所在地'],
    ['期望工作城市', '期望城市'],
    ['请输入（必填）姓名**', '姓名'],
    ['ＧＰＡ（可选）', 'gpa'],
    ['个人\u200b简介', '个人简介'],
    ['姓\u0000名', '姓 名'],
  ];

  it.each(cases)('%s → %s', (input, expected) => {
    expect(normalizeLabel(input)).toBe(expected);
  });

  it('长文本不会抛异常', () => {
    const long = '请输入'.repeat(4000);
    expect(() => normalizeLabel(long)).not.toThrow();
  });
});

describe('相似度工具', () => {
  it('编辑距离在阈值内提前返回', () => {
    expect(editDistance('school', 'schule')).toBeLessThanOrEqual(4);
    expect(editDistance('abc', 'xyz', 1)).toBeGreaterThan(1);
  });

  it('Dice 对中文近义词有区分度', () => {
    expect(diceCoefficient('毕业院校', '毕业学校')).toBeGreaterThan(0.3);
    expect(diceCoefficient('毕业院校', '手机号码')).toBeLessThan(0.2);
  });

  it('camelCase 拆词', () => {
    expect(tokenize('candidateName')).toEqual(['candidate', 'name']);
    expect(tokenize('user_email')).toEqual(['user', 'email']);
  });
});

describe('概念词典', () => {
  it('概念数量不少于 60 且唯一', () => {
    expect(CONCEPTS.length).toBeGreaterThanOrEqual(60);
    const ids = CONCEPTS.map((concept) => concept.concept);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('Tier1 规则打分', () => {
  it('别名精确命中给 0.92', () => {
    const scores = scoreTier1(field('姓名'));
    expect(scores[0]?.concept).toBe('basics.fullName');
    expect(scores[0]?.score).toBeCloseTo(0.92, 2);
  });

  it('autocomplete 精确映射给 0.98', () => {
    const scores = scoreTier1(field('联系人', { autocomplete: 'tel' }));
    expect(scores[0]?.concept).toBe('basics.phone');
    expect(scores[0]?.score).toBeCloseTo(0.98, 2);
  });

  it('placeholder 标签最高只给 0.65', () => {
    const scores = scoreTier1(field('请输入姓名', { labelSource: 'placeholder' }));
    const top = scores.find((item) => item.concept === 'basics.fullName');
    expect(top?.score).toBeLessThanOrEqual(0.65);
  });

  it('name 词元命中给 0.72', () => {
    const scores = scoreTier1(field('其他信息', { nameHint: 'email' }));
    const top = scores.find((item) => item.concept === 'basics.email');
    expect(top?.score).toBeGreaterThan(0);
    expect(top?.score).toBeLessThanOrEqual(0.72);
  });
});

describe('Tier2 语义打分', () => {
  it('改写标签仍能得到合理分数', () => {
    const scores = scoreTier2(
      field('目前所在城市', { section: '基本信息', context: '请填写现居城市' }),
    );
    const top = scores.find((item) => item.concept === 'basics.location');
    expect(top?.score).toBeGreaterThanOrEqual(0.35);
  });

  it('控件不兼容的概念被过滤', () => {
    const scores = scoreTier2(field('学历', { control: 'checkbox' }));
    expect(scores.some((item) => item.concept === 'education.degree')).toBe(false);
  });

  it('区块先验用于同名字段消歧', () => {
    const scores = scoreTier2(field('就读起始时间', { section: '教育经历', control: 'date' }));
    const scoreOf = (concept: string): number =>
      scores.find((item) => item.concept === concept)?.score ?? 0;
    expect(scoreOf('education.startDate')).toBeGreaterThan(scoreOf('work.startDate'));
  });
});

describe('选项对齐', () => {
  const options = [
    { value: '1', label: '男' },
    { value: '2', label: '女' },
    { value: '3', label: '不便透露' },
  ];

  it('按 label 精确对齐', () => {
    expect(matchOption('男', options)?.value).toBe('1');
  });

  it('支持同义写法', () => {
    expect(matchOption('男性', options)?.value).toBe('1');
  });

  it('无匹配时返回 null', () => {
    expect(matchOption('未知', options)).toBeNull();
  });

  it('学历选项对齐', () => {
    const degrees = [
      { value: 'a', label: '本科' },
      { value: 'b', label: '硕士研究生' },
    ];
    expect(matchOption('硕士', degrees)?.value).toBe('b');
  });
});

describe('证据检索', () => {
  const bundle = sampleProfileBundle();
  const index = buildEvidenceIndex(bundle);

  it('基本信息按概念取到明文', () => {
    const entries = evidenceForConcept(index, 'basics.phone', field('手机号'), 2);
    expect(entries[0]?.display).toBe('13800138000');
    expect(entries[0]?.path).toContain('手机');
  });

  it('教育经历按毕业时间倒序', () => {
    const entries = evidenceForConcept(index, 'education.school', field('学校'), 3);
    expect(entries.map((entry) => entry.display)).toEqual(['浙江大学', '南京大学']);
  });

  it('技能聚合条目优先用于文本框', () => {
    const entries = evidenceForConcept(index, 'skill.name', field('专业技能'), 3);
    expect(entries[0]?.display).toBe('Go、Python');
  });

  it('QA 按问题相似度排序', () => {
    const entries = evidenceForConcept(
      index,
      'qa.careerPlan',
      field('职业规划', { control: 'textarea' }),
      2,
    );
    expect(entries[0]?.display).toContain('架构');
  });

  it('发给 AI 的强标识已掩码，本地仍保留明文', () => {
    const phone = evidenceForConcept(index, 'basics.phone', field('手机号'), 1)[0];
    expect(phone?.display).toBe('13800138000');
    const item = toEvidenceItem(phone as NonNullable<typeof phone>);
    expect(item.text).not.toContain('13800138000');
    expect(item.text).toContain('138****00');

    const email = evidenceForConcept(index, 'basics.email', field('邮箱'), 1)[0];
    const emailItem = toEvidenceItem(email as NonNullable<typeof email>);
    expect(emailItem.text).not.toContain('zhangsan@');
    expect(emailItem.text).toContain('@example.com');
  });

  it('evidenceId 稳定且符合契约', () => {
    const first = evidenceForConcept(index, 'basics.email', field('邮箱'), 1)[0];
    const second = evidenceForConcept(
      buildEvidenceIndex(bundle),
      'basics.email',
      field('邮箱'),
      1,
    )[0];
    expect(first?.evidenceId).toBe(second?.evidenceId);
    expect(first?.evidenceId).toMatch(/^ev_[a-z0-9]{4,24}$/);
  });
});

describe('（Tier1+Tier2）标注集准确率', () => {
  const result = matchFieldsLocally({
    profile: sampleProfileBundle(),
    fields: LABELED_FIELDS.map((item) => item.field),
    thresholds: { autoSelectThreshold: 0.85, minShowThreshold: 0.55 },
  });

  const predictions = new Map(result.matches.map((match) => [match.fieldId, match]));

  it('逐条诊断输出', () => {
    const wrong = LABELED_FIELDS.filter((item) => {
      const match = predictions.get(item.field.fieldId);
      return match?.concept !== item.concept;
    }).map((item) => {
      const match = predictions.get(item.field.fieldId);
      return `${item.field.label} → ${match?.concept ?? 'null'} (期望 ${item.concept}, ${match?.confidence ?? 0})`;
    });
    if (wrong.length > 0) {
      console.info(`未命中 ${wrong.length} 条:\n${wrong.join('\n')}`);
    }
    expect(wrong.length).toBeLessThanOrEqual(Math.floor(LABELED_FIELDS.length * 0.25));
  });

  it('准确率 ≥ 0.75', () => {
    const correct = LABELED_FIELDS.filter(
      (item) => predictions.get(item.field.fieldId)?.concept === item.concept,
    ).length;
    const accuracy = correct / LABELED_FIELDS.length;
    console.info(
      `标注集准确率 ${(accuracy * 100).toFixed(1)}% (${correct}/${LABELED_FIELDS.length})`,
    );
    expect(accuracy).toBeGreaterThanOrEqual(0.75);
  });

  it('已匹配字段都带有本地证据', () => {
    for (const match of result.matches) {
      if (match.concept !== null && match.unmatchedReason === undefined) {
        expect(match.values.length).toBeGreaterThan(0);
        expect(match.values[0]?.path).not.toBe('');
      }
    }
  });

  it('同名字段按区块消歧', () => {
    const eduStart = result.matches.find(
      (match) => match.label === '入学时间' && match.concept === 'education.startDate',
    );
    const workStart = result.matches.find(
      (match) => match.label === '入职时间' && match.concept === 'work.startDate',
    );
    expect(eduStart?.concept).toBe('education.startDate');
    expect(workStart?.concept).toBe('work.startDate');
  });

  it('多段教育经历标记为需要选择', () => {
    const school = result.matches.find((match) => match.label === '毕业院校');
    expect(school?.values.length).toBe(2);
    expect(school?.ambiguous).toBe(true);
  });

  it('阈值以下不展示', () => {
    const result2 = matchFieldsLocally({
      profile: sampleProfileBundle(),
      fields: [field('随机备注字段', { index: 0 })],
      thresholds: { autoSelectThreshold: 0.85, minShowThreshold: 0.55 },
    });
    const only = result2.matches[0];
    expect(only).toBeDefined();
    expect(only?.concept === null || (only?.confidence ?? 1) < 0.55).toBe(true);
  });
});
