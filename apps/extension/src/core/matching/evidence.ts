import type { EvidenceItem, FieldDescriptor, FieldOption } from '@jobpilot/shared';
import {
  DEGREE_LABELS,
  EMPLOYMENT_LABELS,
  GENDER_LABELS,
  JOB_TYPE_LABELS,
  type ProfileBundle,
} from '@/core/profile/models';
import { addCapturedEvidence } from './captured-evidence';
import { CONCEPT_BY_ID } from './concepts';
import { normalizeLabel } from './normalize';
import { matchOption } from './options';
import type { ConceptDef } from './types';

/** 单条候选证据：既供 AI 阅读，也保存本地还原所需的明文值。 */
export interface EvidenceEntry {
  evidenceId: string;
  concept: string;
  kind: EvidenceItem['kind'];
  /** 发给 AI 的文本，≤ 300 字。 */
  text: string;
  /** 本地还原出的明文值。 */
  display: string;
  /** 人类可读来源路径。 */
  path: string;
  /** 聚合条目（如技能汇总），优先级低于单条。 */
  aggregate?: boolean;
  captured?: boolean;
}

export interface QaEvidence {
  entry: EvidenceEntry;
  question: string;
}

export interface EvidenceIndex {
  byConcept: Map<string, EvidenceEntry[]>;
  qa: QaEvidence[];
  byId: Map<string, EvidenceEntry>;
}

export const MAX_EVIDENCE_ITEMS = 40;
export const MAX_EVIDENCE_CHARS = 6000;
const MAX_TEXT = 300;

function fnv1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function evidenceIdFor(concept: string, key: string): string {
  return `ev_${fnv1a(`${concept}|${key}`)}`;
}

function truncate(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}

function joinDates(start: string | null, end: string | null): string {
  if (start === null && end === null) {
    return '';
  }
  return `${start ?? '—'}~${end ?? '至今'}`;
}

function formatSalary(min: number | null, max: number | null): string {
  if (min === null && max === null) {
    return '';
  }
  const unit = (value: number): string =>
    value >= 1000 ? `${Math.round(value / 1000)}K` : `${value}`;
  if (min !== null && max !== null) {
    return `${unit(min)}-${unit(max)}`;
  }
  return min !== null ? `${unit(min)} 起` : `${unit(max as number)} 以内`;
}

/** 构建按概念索引的证据集合。纯函数，不触碰数据库。 */
export function buildEvidenceIndex(profile: ProfileBundle): EvidenceIndex {
  const byConcept = new Map<string, EvidenceEntry[]>();
  const byId = new Map<string, EvidenceEntry>();
  const qa: QaEvidence[] = [];

  const push = (
    concept: string,
    key: string,
    display: string | null | undefined,
    path: string,
    textPrefix: string,
    aggregate = false,
  ): void => {
    const value = (display ?? '').trim();
    if (value === '') {
      return;
    }
    const entry: EvidenceEntry = {
      evidenceId: evidenceIdFor(concept, key),
      concept,
      kind: CONCEPT_BY_ID.get(concept)?.kind ?? 'basic',
      text: truncate(`${textPrefix}：${value}`, MAX_TEXT),
      display: value,
      path,
      ...(aggregate ? { aggregate: true } : {}),
    };
    const list = byConcept.get(concept) ?? [];
    list.push(entry);
    byConcept.set(concept, list);
    byId.set(entry.evidenceId, entry);
  };

  const basics = profile.basics;
  push('basics.fullName', 'fullName', basics.fullName, '基本信息 › 姓名', '姓名');
  push(
    'basics.gender',
    'gender',
    basics.gender === null ? null : GENDER_LABELS[basics.gender],
    '基本信息 › 性别',
    '性别',
  );
  push('basics.birthDate', 'birthDate', basics.birthDate, '基本信息 › 出生日期', '出生日期');
  push('basics.phone', 'phone', basics.phone, '基本信息 › 手机', '手机');
  push('basics.email', 'email', basics.email, '基本信息 › 邮箱', '邮箱');
  push('basics.wechat', 'wechat', basics.wechat, '基本信息 › 微信', '微信');
  push('basics.idNumber', 'idNumber', basics.idNumber, '基本信息 › 身份证号', '身份证号');
  push('basics.location', 'location', basics.location, '基本信息 › 所在地', '所在地');
  push('basics.hometown', 'hometown', basics.hometown, '基本信息 › 籍贯', '籍贯');
  push(
    'basics.politicalStatus',
    'politicalStatus',
    basics.politicalStatus,
    '基本信息 › 政治面貌',
    '政治面貌',
  );
  push('basics.website', 'website', basics.website, '基本信息 › 个人网站', '个人网站');
  push('basics.github', 'github', basics.github, '基本信息 › GitHub', 'GitHub');
  push('basics.linkedin', 'linkedin', basics.linkedin, '基本信息 › LinkedIn', 'LinkedIn');
  push('basics.summary', 'summary', basics.summary, '基本信息 › 个人简介', '个人简介');

  const educations = [...profile.educations].sort((left, right) =>
    (right.endDate ?? '').localeCompare(left.endDate ?? ''),
  );
  for (const education of educations) {
    const summary = [
      education.school,
      education.major,
      DEGREE_LABELS[education.degree],
      joinDates(education.startDate, education.endDate),
    ]
      .filter((part) => part !== '')
      .join(' ');
    const prefix = `教育经历 ${summary}`;
    const base = `教育经历 › ${education.school}`;
    push('education.school', `${education.id}:school`, education.school, `${base} › 学校`, prefix);
    push('education.major', `${education.id}:major`, education.major, `${base} › 专业`, prefix);
    push(
      'education.degree',
      `${education.id}:degree`,
      DEGREE_LABELS[education.degree],
      `${base} › 学历`,
      prefix,
    );
    push(
      'education.startDate',
      `${education.id}:start`,
      education.startDate,
      `${base} › 入学时间`,
      prefix,
    );
    push(
      'education.endDate',
      `${education.id}:end`,
      education.endDate,
      `${base} › 毕业时间`,
      prefix,
    );
    push('education.gpa', `${education.id}:gpa`, education.gpa, `${base} › 绩点`, prefix);
    push('education.rank', `${education.id}:rank`, education.rank, `${base} › 排名`, prefix);
    push('education.city', `${education.id}:city`, education.city, `${base} › 所在地`, prefix);
    push(
      'education.courses',
      `${education.id}:courses`,
      education.courses.join('、'),
      `${base} › 主修课程`,
      prefix,
    );
    push(
      'education.honors',
      `${education.id}:honors`,
      education.honors.join('、'),
      `${base} › 荣誉`,
      prefix,
    );
    push(
      'education.description',
      `${education.id}:description`,
      education.description,
      `${base} › 描述`,
      prefix,
    );
  }

  const works = [...profile.workExperiences].sort((left, right) =>
    (right.endDate ?? '').localeCompare(left.endDate ?? ''),
  );
  for (const work of works) {
    const summary = [
      work.company,
      work.department,
      work.title,
      joinDates(work.startDate, work.endDate),
    ]
      .filter((part) => part !== '')
      .join(' ');
    const prefix = `工作经历 ${summary}`;
    const base = `工作经历 › ${work.company}`;
    push('work.company', `${work.id}:company`, work.company, `${base} › 公司`, prefix);
    push('work.department', `${work.id}:department`, work.department, `${base} › 部门`, prefix);
    push('work.title', `${work.id}:title`, work.title, `${base} › 职位`, prefix);
    push(
      'work.employmentType',
      `${work.id}:type`,
      EMPLOYMENT_LABELS[work.employmentType],
      `${base} › 工作性质`,
      prefix,
    );
    push('work.city', `${work.id}:city`, work.city, `${base} › 工作地点`, prefix);
    push('work.startDate', `${work.id}:start`, work.startDate, `${base} › 入职时间`, prefix);
    push('work.endDate', `${work.id}:end`, work.endDate, `${base} › 离职时间`, prefix);
    push(
      'work.description',
      `${work.id}:description`,
      work.description,
      `${base} › 工作内容`,
      prefix,
    );
    push(
      'work.achievements',
      `${work.id}:achievements`,
      work.achievements.join('；'),
      `${base} › 工作业绩`,
      prefix,
    );
    push(
      'work.techStack',
      `${work.id}:techStack`,
      work.techStack.join('、'),
      `${base} › 技术栈`,
      prefix,
    );
  }

  for (const project of profile.projects) {
    const summary = [project.name, project.role, joinDates(project.startDate, project.endDate)]
      .filter((part) => part !== '')
      .join(' ');
    const prefix = `项目经历 ${summary}`;
    const base = `项目经历 › ${project.name}`;
    push('project.name', `${project.id}:name`, project.name, `${base} › 项目名称`, prefix);
    push('project.role', `${project.id}:role`, project.role, `${base} › 角色`, prefix);
    push(
      'project.startDate',
      `${project.id}:start`,
      project.startDate,
      `${base} › 开始时间`,
      prefix,
    );
    push('project.endDate', `${project.id}:end`, project.endDate, `${base} › 结束时间`, prefix);
    push(
      'project.background',
      `${project.id}:background`,
      project.background,
      `${base} › 背景`,
      prefix,
    );
    push(
      'project.responsibilities',
      `${project.id}:responsibilities`,
      project.responsibilities.join('；'),
      `${base} › 负责内容`,
      prefix,
    );
    push(
      'project.achievements',
      `${project.id}:achievements`,
      project.achievements.join('；'),
      `${base} › 项目成果`,
      prefix,
    );
    push(
      'project.techStack',
      `${project.id}:techStack`,
      project.techStack.join('、'),
      `${base} › 技术栈`,
      prefix,
    );
    project.links.forEach((link, index) => {
      push('project.links', `${project.id}:link:${index}`, link, `${base} › 项目链接`, prefix);
    });
  }

  if (profile.skills.length > 0) {
    push(
      'skill.name',
      'aggregate',
      profile.skills.map((skill) => skill.name).join('、'),
      '技能 › 汇总',
      '专业技能',
      true,
    );
  }
  for (const skill of profile.skills) {
    const base = `技能 › ${skill.name}`;
    push('skill.name', `${skill.id}:name`, skill.name, `${base} › 名称`, '技能');
    push('skill.category', `${skill.id}:category`, skill.category, `${base} › 类别`, '技能');
    push('skill.level', `${skill.id}:level`, `${skill.level}/5`, `${base} › 熟练程度`, '技能');
    push(
      'skill.years',
      `${skill.id}:years`,
      skill.years === null ? null : String(skill.years),
      `${base} › 年限`,
      '技能',
    );
    push('skill.evidence', `${skill.id}:evidence`, skill.evidence, `${base} › 说明`, '技能');
  }

  for (const certificate of profile.certificates) {
    const base = `证书 › ${certificate.name}`;
    push('certificate.name', `${certificate.id}:name`, certificate.name, `${base} › 名称`, '证书');
    push(
      'certificate.issuer',
      `${certificate.id}:issuer`,
      certificate.issuer,
      `${base} › 颁发机构`,
      '证书',
    );
    push(
      'certificate.issueDate',
      `${certificate.id}:date`,
      certificate.issueDate,
      `${base} › 获得时间`,
      '证书',
    );
    push(
      'certificate.score',
      `${certificate.id}:score`,
      certificate.score,
      `${base} › 成绩`,
      '证书',
    );
    push(
      'certificate.credentialId',
      `${certificate.id}:credentialId`,
      certificate.credentialId,
      `${base} › 证书编号`,
      '证书',
    );
  }

  for (const award of profile.awards) {
    const base = `奖项 › ${award.name}`;
    push('award.name', `${award.id}:name`, award.name, `${base} › 名称`, '奖项');
    push('award.level', `${award.id}:level`, award.level, `${base} › 级别`, '奖项');
    push('award.date', `${award.id}:date`, award.date, `${base} › 获奖时间`, '奖项');
    push(
      'award.description',
      `${award.id}:description`,
      award.description,
      `${base} › 描述`,
      '奖项',
    );
  }

  const intent = profile.jobIntent;
  push('intent.cities', 'cities', intent.cities.join('、'), '求职意向 › 期望城市', '期望城市');
  push('intent.roles', 'roles', intent.roles.join('、'), '求职意向 › 期望岗位', '期望岗位');
  push(
    'intent.industries',
    'industries',
    intent.industries.join('、'),
    '求职意向 › 期望行业',
    '期望行业',
  );
  push(
    'intent.salary',
    'salary',
    formatSalary(intent.salaryMin, intent.salaryMax),
    '求职意向 › 期望薪资',
    '期望薪资',
  );
  push(
    'intent.availableDate',
    'availableDate',
    intent.availableDate,
    '求职意向 › 到岗时间',
    '到岗时间',
  );
  push(
    'intent.jobType',
    'jobType',
    JOB_TYPE_LABELS[intent.jobType],
    '求职意向 › 求职类型',
    '求职类型',
  );
  push(
    'intent.remote',
    'remote',
    intent.remote === null ? null : intent.remote ? '接受远程' : '不接受远程',
    '求职意向 › 远程办公',
    '远程办公',
  );

  for (const pair of profile.qaPairs) {
    const answer = pair.answer.trim();
    if (answer === '') {
      continue;
    }
    const entry: EvidenceEntry = {
      evidenceId: evidenceIdFor('qa', pair.id),
      concept: 'qa.selfEvaluation',
      kind: 'qa',
      text: truncate(`问答：${pair.question}\n${answer}`, MAX_TEXT),
      display: truncate(answer, 5000),
      path: `常见问答 › ${pair.question}`,
    };
    qa.push({ entry, question: pair.question });
    byId.set(entry.evidenceId, entry);
  }

  const index = { byConcept, qa, byId };
  addCapturedEvidence(index, profile);
  return index;
}

/** 按概念取候选证据；QA 类概念按问题相似度排序。 */
export function evidenceForConcept(
  index: EvidenceIndex,
  concept: string,
  field: FieldDescriptor,
  limit = 3,
): EvidenceEntry[] {
  if (concept.startsWith('qa.')) {
    const target = normalizeLabel(`${field.label} ${field.context ?? ''}`);
    const ranked = index.qa
      .map((item) => {
        const question = normalizeLabel(item.question);
        const overlap =
          question === '' || target === ''
            ? 0
            : question.includes(target) || target.includes(question)
              ? 0.9
              : similarity(target, question);
        return { entry: item.entry, score: overlap };
      })
      .filter((item) => item.score >= 0.35)
      .sort((left, right) => right.score - left.score);
    if (ranked.length > 0) {
      return ranked.slice(0, limit).map((item) => item.entry);
    }
    return index.qa.slice(0, limit).map((item) => item.entry);
  }

  const entries = index.byConcept.get(concept) ?? [];
  if (concept === 'skill.name' && entries.length > 1) {
    const aggregate = entries.filter((entry) => entry.aggregate === true);
    const individual = entries.filter((entry) => entry.aggregate !== true);
    const prefersAggregate = field.control === 'text' || field.control === 'textarea';
    const ordered = prefersAggregate
      ? [...aggregate, ...individual]
      : [...individual, ...aggregate];
    return ordered.slice(0, limit);
  }
  return entries.slice(0, entries.some((entry) => entry.captured === true) ? 500 : limit);
}

function similarity(left: string, right: string): number {
  if (left === '' || right === '') {
    return 0;
  }
  const shorter = left.length <= right.length ? left : right;
  const longer = left.length <= right.length ? right : left;
  if (shorter.length < 2) {
    return left === right ? 1 : 0;
  }
  let matched = 0;
  for (let index = 0; index < shorter.length - 1; index += 1) {
    if (longer.includes(shorter.slice(index, index + 2))) {
      matched += 1;
    }
  }
  return matched / Math.max(1, shorter.length - 1);
}

/**
 * 强标识掩码：AI 只需要「这是一条手机号/邮箱」，不需要完整值。
 * 本地用 evidenceId 还原明文，掩码不影响填写。
 */
function maskValue(concept: string, display: string): string {
  switch (concept) {
    case 'basics.phone': {
      const digits = display.replace(/\s+/g, '');
      return digits.length >= 7 ? `${digits.slice(0, 3)}****${digits.slice(-2)}` : '***';
    }
    case 'basics.email': {
      const at = display.indexOf('@');
      if (at <= 0) {
        return '***';
      }
      return `${display.slice(0, 1)}***${display.slice(at)}`;
    }
    case 'basics.idNumber':
      return display.length >= 8 ? `${display.slice(0, 3)}***********${display.slice(-2)}` : '***';
    case 'basics.wechat':
      return `${display.slice(0, 2)}***`;
    case 'basics.birthDate':
      return '****-**-**';
    default:
      return display;
  }
}

function maskedText(entry: EvidenceEntry): string {
  if (entry.captured === true) return entry.text;
  const masked = maskValue(entry.concept, entry.display);
  if (masked === entry.display) {
    return entry.text;
  }
  return entry.text.split(entry.display).join(masked);
}

/** 转成发给 AI 的最小结构。 */
export function toEvidenceItem(entry: EvidenceEntry): EvidenceItem {
  const concept = CONCEPT_BY_ID.get(entry.concept);
  const tags = entry.concept.split('.').concat(concept?.kind ?? []);
  return {
    evidenceId: entry.evidenceId,
    text: truncate(maskedText(entry), MAX_TEXT),
    kind: entry.kind,
    tags: tags.map((tag) => truncate(tag, 40)).slice(0, 12),
    charCount: entry.text.length,
  };
}

/** 去重并按条数/字符预算裁剪。 */
export function compactEvidence(entries: EvidenceEntry[]): EvidenceItem[] {
  const seen = new Set<string>();
  const output: EvidenceItem[] = [];
  let chars = 0;
  for (const entry of entries) {
    if (seen.has(entry.evidenceId)) {
      continue;
    }
    if (output.length >= MAX_EVIDENCE_ITEMS) {
      break;
    }
    const item = toEvidenceItem(entry);
    const nextChars = chars + item.charCount;
    if (nextChars > MAX_EVIDENCE_CHARS) {
      break;
    }
    seen.add(entry.evidenceId);
    output.push(item);
    chars = nextChars;
  }
  return output;
}

/** 解析选项：下拉/单选必须命中页面选项，否则返回 null。 */
export function resolveDisplay(
  entry: EvidenceEntry,
  options: FieldOption[],
): { value: string; display: string; optionMissing: boolean } {
  if (options.length === 0) {
    return { value: entry.display, display: entry.display, optionMissing: false };
  }
  const matched = matchOption(entry.display, options);
  if (matched === null) {
    return { value: entry.display, display: entry.display, optionMissing: true };
  }
  return { value: matched.value, display: matched.label, optionMissing: false };
}

export function conceptOf(concept: string): ConceptDef | undefined {
  return CONCEPT_BY_ID.get(concept);
}
