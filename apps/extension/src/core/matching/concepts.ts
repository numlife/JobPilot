import type { FieldControl } from '@jobpilot/shared';
import type { ConceptDef } from './types';

/**
 * 标准字段词典（Tier1/Tier2 的唯一数据源）。
 * 新增概念只需在此追加，不改匹配逻辑；测试会校验 concept 唯一性与别名冲突。
 */

const SHORT: FieldControl[] = [
  'text',
  'textarea',
  'select',
  'radio',
  'custom-select',
  'contenteditable',
];
const LONG: FieldControl[] = ['textarea', 'contenteditable', 'text'];
const DATE: FieldControl[] = ['date', 'text'];
const ENUM: FieldControl[] = ['select', 'radio', 'custom-select', 'text', 'contenteditable'];
const BOOL: FieldControl[] = ['checkbox', 'radio', 'select'];
const NUMBER: FieldControl[] = ['text', 'select', 'custom-select', 'radio'];
const LIST: FieldControl[] = ['text', 'textarea', 'contenteditable', 'select', 'custom-select'];

const BASIC_SECTIONS = ['基本信息', '个人信息', '个人资料', '联系方式', '基本资料'];
const EDU_SECTIONS = ['教育经历', '教育背景', '教育信息', '学历信息', '学习经历', '教育'];
const WORK_SECTIONS = ['工作经历', '工作经验', '实习经历', '职业经历', '工作信息'];
const PROJECT_SECTIONS = ['项目经历', '项目经验', '项目信息', '科研项目', '项目'];
const SKILL_SECTIONS = ['技能', '专业技能', '技能特长', '技能证书'];
const CERT_SECTIONS = ['证书', '资格证书', '证书奖项', '资质证书'];
const AWARD_SECTIONS = ['奖项', '获奖', '荣誉', '奖励'];
const INTENT_SECTIONS = ['求职意向', '求职意愿', '应聘信息', '岗位意向', '意向信息'];

export const CONCEPTS: readonly ConceptDef[] = [
  {
    concept: 'basics.fullName',
    pathTemplate: '/basics/fullName',
    valueType: 'shortText',
    aliases: {
      zh: ['姓名', '名字', '真实姓名', '中文姓名', '申请人姓名'],
      en: ['full name', 'name', 'applicant name'],
    },
    autocompleteTokens: ['name', 'given-name', 'family-name'],
    controlAffinity: SHORT,
    sectionAffinity: BASIC_SECTIONS,
    kind: 'basic',
  },
  {
    concept: 'basics.gender',
    pathTemplate: '/basics/gender',
    valueType: 'enum',
    aliases: { zh: ['性别'], en: ['gender', 'sex'] },
    autocompleteTokens: ['sex'],
    controlAffinity: ENUM,
    sectionAffinity: BASIC_SECTIONS,
    kind: 'basic',
  },
  {
    concept: 'basics.birthDate',
    pathTemplate: '/basics/birthDate',
    valueType: 'date',
    aliases: {
      zh: ['出生日期', '生日', '出生年月', '出生时间'],
      en: ['birth date', 'date of birth'],
    },
    autocompleteTokens: ['bday'],
    controlAffinity: DATE,
    sectionAffinity: BASIC_SECTIONS,
    kind: 'basic',
  },
  {
    concept: 'basics.phone',
    pathTemplate: '/basics/phone',
    valueType: 'shortText',
    aliases: {
      zh: ['手机', '手机号', '联系电话', '电话号码', '联系方式'],
      en: ['phone', 'mobile', 'telephone'],
    },
    autocompleteTokens: ['tel', 'tel-national'],
    controlAffinity: SHORT,
    sectionAffinity: BASIC_SECTIONS,
    kind: 'basic',
    sensitive: true,
  },
  {
    concept: 'basics.email',
    pathTemplate: '/basics/email',
    valueType: 'shortText',
    aliases: { zh: ['邮箱', '电子邮件', '邮件', '电子信箱'], en: ['email', 'e-mail', 'mail'] },
    autocompleteTokens: ['email'],
    controlAffinity: SHORT,
    sectionAffinity: BASIC_SECTIONS,
    kind: 'basic',
    sensitive: true,
  },
  {
    concept: 'basics.wechat',
    pathTemplate: '/basics/wechat',
    valueType: 'shortText',
    aliases: { zh: ['微信', '微信号', '微信账号'], en: ['wechat', 'weixin'] },
    controlAffinity: SHORT,
    sectionAffinity: BASIC_SECTIONS,
    kind: 'basic',
    sensitive: true,
  },
  {
    concept: 'basics.idNumber',
    pathTemplate: '/basics/idNumber',
    valueType: 'shortText',
    aliases: {
      zh: ['身份证', '身份证号', '证件号', '证件号码'],
      en: ['id number', 'identity number'],
    },
    controlAffinity: SHORT,
    sectionAffinity: BASIC_SECTIONS,
    kind: 'basic',
    sensitive: true,
  },
  {
    concept: 'basics.location',
    pathTemplate: '/basics/location',
    valueType: 'shortText',
    aliases: {
      zh: ['所在地', '现居地', '居住城市', '常住城市', '当前所在地', '所在地区'],
      en: ['location', 'current city'],
    },
    autocompleteTokens: ['address-level2'],
    controlAffinity: SHORT,
    sectionAffinity: BASIC_SECTIONS,
    kind: 'basic',
  },
  {
    concept: 'basics.hometown',
    pathTemplate: '/basics/hometown',
    valueType: 'shortText',
    aliases: { zh: ['籍贯', '户口所在地', '生源地', '户籍'], en: ['hometown', 'native place'] },
    controlAffinity: SHORT,
    sectionAffinity: BASIC_SECTIONS,
    kind: 'basic',
  },
  {
    concept: 'basics.politicalStatus',
    pathTemplate: '/basics/politicalStatus',
    valueType: 'enum',
    aliases: { zh: ['政治面貌', '党派'], en: ['political status'] },
    controlAffinity: ENUM,
    sectionAffinity: BASIC_SECTIONS,
    kind: 'basic',
  },
  {
    concept: 'basics.website',
    pathTemplate: '/basics/website',
    valueType: 'shortText',
    aliases: { zh: ['个人网站', '个人主页', '主页', '博客'], en: ['website', 'homepage', 'blog'] },
    autocompleteTokens: ['url'],
    controlAffinity: SHORT,
    sectionAffinity: BASIC_SECTIONS,
    kind: 'basic',
  },
  {
    concept: 'basics.github',
    pathTemplate: '/basics/github',
    valueType: 'shortText',
    aliases: { zh: ['代码仓库', '开源主页'], en: ['github', 'gitlab', 'repository'] },
    controlAffinity: SHORT,
    sectionAffinity: BASIC_SECTIONS,
    kind: 'basic',
  },
  {
    concept: 'basics.linkedin',
    pathTemplate: '/basics/linkedin',
    valueType: 'shortText',
    aliases: { zh: ['领英'], en: ['linkedin'] },
    controlAffinity: SHORT,
    sectionAffinity: BASIC_SECTIONS,
    kind: 'basic',
  },
  {
    concept: 'basics.summary',
    pathTemplate: '/basics/summary',
    valueType: 'longText',
    aliases: {
      zh: ['个人简介', '个人概述', '简历摘要', '个人总结'],
      en: ['summary', 'profile summary'],
    },
    controlAffinity: LONG,
    sectionAffinity: BASIC_SECTIONS,
    kind: 'basic',
  },

  {
    concept: 'education.school',
    pathTemplate: '/educations/{i}/school',
    valueType: 'shortText',
    aliases: {
      zh: ['学校', '学校名称', '毕业学校', '就读学校', '毕业院校', '院校'],
      en: ['school', 'university', 'college', 'institution'],
    },
    autocompleteTokens: ['organization'],
    controlAffinity: SHORT,
    sectionAffinity: EDU_SECTIONS,
    kind: 'education',
  },
  {
    concept: 'education.major',
    pathTemplate: '/educations/{i}/major',
    valueType: 'shortText',
    aliases: {
      zh: ['专业', '专业名称', '所学专业', '主修专业'],
      en: ['major', 'field of study', 'discipline'],
    },
    controlAffinity: SHORT,
    sectionAffinity: EDU_SECTIONS,
    kind: 'education',
  },
  {
    concept: 'education.degree',
    pathTemplate: '/educations/{i}/degree',
    valueType: 'enum',
    aliases: { zh: ['学历', '学位', '最高学历', '学历层次'], en: ['degree', 'education level'] },
    controlAffinity: ENUM,
    sectionAffinity: EDU_SECTIONS,
    kind: 'education',
  },
  {
    concept: 'education.startDate',
    pathTemplate: '/educations/{i}/startDate',
    valueType: 'month',
    aliases: {
      zh: ['开始时间', '入学时间', '就读起始时间'],
      en: ['start date', 'enrollment date'],
    },
    controlAffinity: DATE,
    sectionAffinity: EDU_SECTIONS,
    kind: 'education',
  },
  {
    concept: 'education.endDate',
    pathTemplate: '/educations/{i}/endDate',
    valueType: 'month',
    aliases: { zh: ['结束时间', '毕业时间', '预计毕业时间'], en: ['end date', 'graduation date'] },
    controlAffinity: DATE,
    sectionAffinity: EDU_SECTIONS,
    kind: 'education',
  },
  {
    concept: 'education.gpa',
    pathTemplate: '/educations/{i}/gpa',
    valueType: 'shortText',
    aliases: { zh: ['绩点', '平均绩点', '成绩'], en: ['gpa', 'grade point average'] },
    controlAffinity: SHORT,
    sectionAffinity: EDU_SECTIONS,
    kind: 'education',
  },
  {
    concept: 'education.rank',
    pathTemplate: '/educations/{i}/rank',
    valueType: 'shortText',
    aliases: { zh: ['排名', '专业排名', '年级排名'], en: ['rank', 'ranking'] },
    controlAffinity: SHORT,
    sectionAffinity: EDU_SECTIONS,
    kind: 'education',
  },
  {
    concept: 'education.city',
    pathTemplate: '/educations/{i}/city',
    valueType: 'shortText',
    aliases: { zh: ['学校所在地', '就读城市', '院校所在地'], en: ['school location'] },
    controlAffinity: SHORT,
    sectionAffinity: EDU_SECTIONS,
    kind: 'education',
  },
  {
    concept: 'education.courses',
    pathTemplate: '/educations/{i}/courses',
    valueType: 'list',
    aliases: {
      zh: ['主修课程', '主修科目', '专业课程', '核心课程'],
      en: ['courses', 'main courses'],
    },
    controlAffinity: LIST,
    sectionAffinity: EDU_SECTIONS,
    kind: 'education',
  },
  {
    concept: 'education.honors',
    pathTemplate: '/educations/{i}/honors',
    valueType: 'list',
    aliases: { zh: ['在校荣誉', '奖学金', '荣誉奖项', '奖励'], en: ['honors', 'scholarship'] },
    controlAffinity: LIST,
    sectionAffinity: EDU_SECTIONS,
    kind: 'education',
  },
  {
    concept: 'education.description',
    pathTemplate: '/educations/{i}/description',
    valueType: 'longText',
    aliases: { zh: ['教育经历描述', '在校经历', '学习经历描述'], en: ['education description'] },
    controlAffinity: LONG,
    sectionAffinity: EDU_SECTIONS,
    kind: 'education',
  },

  {
    concept: 'work.company',
    pathTemplate: '/workExperiences/{i}/company',
    valueType: 'shortText',
    aliases: {
      zh: ['公司', '公司名称', '工作单位', '雇主', '单位名称'],
      en: ['company', 'employer', 'organization'],
    },
    autocompleteTokens: ['organization'],
    controlAffinity: SHORT,
    sectionAffinity: WORK_SECTIONS,
    kind: 'work',
  },
  {
    concept: 'work.department',
    pathTemplate: '/workExperiences/{i}/department',
    valueType: 'shortText',
    aliases: { zh: ['部门', '所属部门', '所在部门'], en: ['department', 'team'] },
    controlAffinity: SHORT,
    sectionAffinity: WORK_SECTIONS,
    kind: 'work',
  },
  {
    concept: 'work.title',
    pathTemplate: '/workExperiences/{i}/title',
    valueType: 'shortText',
    aliases: { zh: ['职位', '岗位', '职位名称', '职务'], en: ['title', 'job title', 'position'] },
    autocompleteTokens: ['organization-title'],
    controlAffinity: SHORT,
    sectionAffinity: WORK_SECTIONS,
    kind: 'work',
  },
  {
    concept: 'work.employmentType',
    pathTemplate: '/workExperiences/{i}/employmentType',
    valueType: 'enum',
    aliases: { zh: ['工作性质', '雇佣类型', '用工性质'], en: ['employment type'] },
    controlAffinity: ENUM,
    sectionAffinity: WORK_SECTIONS,
    kind: 'work',
  },
  {
    concept: 'work.city',
    pathTemplate: '/workExperiences/{i}/city',
    valueType: 'shortText',
    aliases: { zh: ['工作地点', '工作城市', '办公地点'], en: ['work location'] },
    controlAffinity: SHORT,
    sectionAffinity: WORK_SECTIONS,
    kind: 'work',
  },
  {
    concept: 'work.startDate',
    pathTemplate: '/workExperiences/{i}/startDate',
    valueType: 'month',
    aliases: { zh: ['开始时间', '入职时间', '起始时间'], en: ['start date'] },
    controlAffinity: DATE,
    sectionAffinity: WORK_SECTIONS,
    kind: 'work',
  },
  {
    concept: 'work.endDate',
    pathTemplate: '/workExperiences/{i}/endDate',
    valueType: 'month',
    aliases: { zh: ['结束时间', '离职时间', '截止时间'], en: ['end date'] },
    controlAffinity: DATE,
    sectionAffinity: WORK_SECTIONS,
    kind: 'work',
  },
  {
    concept: 'work.description',
    pathTemplate: '/workExperiences/{i}/description',
    valueType: 'longText',
    aliases: {
      zh: ['工作内容', '工作职责', '岗位职责', '职责描述'],
      en: ['job description', 'responsibilities'],
    },
    controlAffinity: LONG,
    sectionAffinity: WORK_SECTIONS,
    kind: 'work',
  },
  {
    concept: 'work.achievements',
    pathTemplate: '/workExperiences/{i}/achievements',
    valueType: 'list',
    aliases: { zh: ['工作业绩', '主要成就', '工作成果'], en: ['achievements', 'accomplishments'] },
    controlAffinity: LIST,
    sectionAffinity: WORK_SECTIONS,
    kind: 'work',
  },
  {
    concept: 'work.techStack',
    pathTemplate: '/workExperiences/{i}/techStack',
    valueType: 'list',
    aliases: { zh: ['技术栈', '使用技术', '技术工具'], en: ['tech stack', 'technologies'] },
    controlAffinity: LIST,
    sectionAffinity: WORK_SECTIONS,
    kind: 'work',
  },

  {
    concept: 'project.name',
    pathTemplate: '/projects/{i}/name',
    valueType: 'shortText',
    aliases: { zh: ['项目名称', '项目名', '项目标题'], en: ['project name', 'project'] },
    controlAffinity: SHORT,
    sectionAffinity: PROJECT_SECTIONS,
    kind: 'project',
  },
  {
    concept: 'project.role',
    pathTemplate: '/projects/{i}/role',
    valueType: 'shortText',
    aliases: { zh: ['项目角色', '担任角色', '我的角色'], en: ['role', 'project role'] },
    controlAffinity: SHORT,
    sectionAffinity: PROJECT_SECTIONS,
    kind: 'project',
  },
  {
    concept: 'project.startDate',
    pathTemplate: '/projects/{i}/startDate',
    valueType: 'month',
    aliases: { zh: ['开始时间', '项目开始时间'], en: ['start date'] },
    controlAffinity: DATE,
    sectionAffinity: PROJECT_SECTIONS,
    kind: 'project',
  },
  {
    concept: 'project.endDate',
    pathTemplate: '/projects/{i}/endDate',
    valueType: 'month',
    aliases: { zh: ['结束时间', '项目结束时间'], en: ['end date'] },
    controlAffinity: DATE,
    sectionAffinity: PROJECT_SECTIONS,
    kind: 'project',
  },
  {
    concept: 'project.background',
    pathTemplate: '/projects/{i}/background',
    valueType: 'longText',
    aliases: {
      zh: ['项目背景', '项目简介', '项目描述'],
      en: ['project background', 'project overview'],
    },
    controlAffinity: LONG,
    sectionAffinity: PROJECT_SECTIONS,
    kind: 'project',
  },
  {
    concept: 'project.responsibilities',
    pathTemplate: '/projects/{i}/responsibilities',
    valueType: 'list',
    aliases: {
      zh: ['负责内容', '项目职责', '我的工作', '主要工作'],
      en: ['responsibilities', 'my contribution'],
    },
    controlAffinity: LIST,
    sectionAffinity: PROJECT_SECTIONS,
    kind: 'project',
  },
  {
    concept: 'project.achievements',
    pathTemplate: '/projects/{i}/achievements',
    valueType: 'list',
    aliases: { zh: ['项目成果', '项目业绩', '项目亮点'], en: ['project results', 'outcomes'] },
    controlAffinity: LIST,
    sectionAffinity: PROJECT_SECTIONS,
    kind: 'project',
  },
  {
    concept: 'project.techStack',
    pathTemplate: '/projects/{i}/techStack',
    valueType: 'list',
    aliases: { zh: ['技术栈', '使用技术', '技术方案'], en: ['tech stack', 'technologies'] },
    controlAffinity: LIST,
    sectionAffinity: PROJECT_SECTIONS,
    kind: 'project',
  },
  {
    concept: 'project.links',
    pathTemplate: '/projects/{i}/links/{j}',
    valueType: 'shortText',
    aliases: { zh: ['项目链接', '项目地址', '仓库地址'], en: ['project link', 'repository url'] },
    controlAffinity: SHORT,
    sectionAffinity: PROJECT_SECTIONS,
    kind: 'project',
  },

  {
    concept: 'skill.category',
    pathTemplate: '/skills/{i}/category',
    valueType: 'shortText',
    aliases: { zh: ['技能类别', '技能分类', '技能类型'], en: ['skill category'] },
    controlAffinity: SHORT,
    sectionAffinity: SKILL_SECTIONS,
    kind: 'skill',
  },
  {
    concept: 'skill.name',
    pathTemplate: '/skills/{i}/name',
    valueType: 'shortText',
    aliases: { zh: ['技能名称', '技能', '掌握技能', '专业技能'], en: ['skill', 'skill name'] },
    controlAffinity: SHORT,
    sectionAffinity: SKILL_SECTIONS,
    kind: 'skill',
  },
  {
    concept: 'skill.level',
    pathTemplate: '/skills/{i}/level',
    valueType: 'enum',
    aliases: {
      zh: ['熟练程度', '掌握程度', '熟练度', '技能水平'],
      en: ['proficiency', 'skill level'],
    },
    controlAffinity: ENUM,
    sectionAffinity: SKILL_SECTIONS,
    kind: 'skill',
  },
  {
    concept: 'skill.years',
    pathTemplate: '/skills/{i}/years',
    valueType: 'number',
    aliases: { zh: ['技能年限', '使用年限', '掌握年限'], en: ['years of experience'] },
    controlAffinity: NUMBER,
    sectionAffinity: SKILL_SECTIONS,
    kind: 'skill',
  },
  {
    concept: 'skill.evidence',
    pathTemplate: '/skills/{i}/evidence',
    valueType: 'longText',
    aliases: { zh: ['技能说明', '技能证明', '技能描述'], en: ['skill evidence'] },
    controlAffinity: LONG,
    sectionAffinity: SKILL_SECTIONS,
    kind: 'skill',
  },

  {
    concept: 'certificate.name',
    pathTemplate: '/certificates/{i}/name',
    valueType: 'shortText',
    aliases: { zh: ['证书名称', '证书', '资格证书名称'], en: ['certificate', 'certificate name'] },
    controlAffinity: SHORT,
    sectionAffinity: CERT_SECTIONS,
    kind: 'certificate',
  },
  {
    concept: 'certificate.issuer',
    pathTemplate: '/certificates/{i}/issuer',
    valueType: 'shortText',
    aliases: { zh: ['颁发机构', '发证机构', '颁发单位'], en: ['issuer', 'issuing organization'] },
    controlAffinity: SHORT,
    sectionAffinity: CERT_SECTIONS,
    kind: 'certificate',
  },
  {
    concept: 'certificate.issueDate',
    pathTemplate: '/certificates/{i}/issueDate',
    valueType: 'month',
    aliases: { zh: ['获得时间', '发证时间', '取得时间'], en: ['issue date'] },
    controlAffinity: DATE,
    sectionAffinity: CERT_SECTIONS,
    kind: 'certificate',
  },
  {
    concept: 'certificate.score',
    pathTemplate: '/certificates/{i}/score',
    valueType: 'shortText',
    aliases: { zh: ['成绩', '分数', '考试成绩'], en: ['score', 'grade'] },
    controlAffinity: SHORT,
    sectionAffinity: CERT_SECTIONS,
    kind: 'certificate',
  },
  {
    concept: 'certificate.credentialId',
    pathTemplate: '/certificates/{i}/credentialId',
    valueType: 'shortText',
    aliases: { zh: ['证书编号', '证书号码'], en: ['credential id', 'certificate number'] },
    controlAffinity: SHORT,
    sectionAffinity: CERT_SECTIONS,
    kind: 'certificate',
  },

  {
    concept: 'award.name',
    pathTemplate: '/awards/{i}/name',
    valueType: 'shortText',
    aliases: { zh: ['奖项名称', '奖项', '获奖名称'], en: ['award', 'award name'] },
    controlAffinity: SHORT,
    sectionAffinity: AWARD_SECTIONS,
    kind: 'award',
  },
  {
    concept: 'award.level',
    pathTemplate: '/awards/{i}/level',
    valueType: 'enum',
    aliases: { zh: ['奖项级别', '获奖级别', '奖项等级'], en: ['award level'] },
    controlAffinity: ENUM,
    sectionAffinity: AWARD_SECTIONS,
    kind: 'award',
  },
  {
    concept: 'award.date',
    pathTemplate: '/awards/{i}/date',
    valueType: 'month',
    aliases: { zh: ['获奖时间', '获奖日期'], en: ['award date'] },
    controlAffinity: DATE,
    sectionAffinity: AWARD_SECTIONS,
    kind: 'award',
  },
  {
    concept: 'award.description',
    pathTemplate: '/awards/{i}/description',
    valueType: 'longText',
    aliases: { zh: ['奖项描述', '获奖说明'], en: ['award description'] },
    controlAffinity: LONG,
    sectionAffinity: AWARD_SECTIONS,
    kind: 'award',
  },

  {
    concept: 'intent.cities',
    pathTemplate: '/jobIntent/cities',
    valueType: 'list',
    aliases: {
      zh: ['期望城市', '意向城市', '期望工作城市', '意向地区'],
      en: ['preferred cities', 'desired location'],
    },
    controlAffinity: LIST,
    sectionAffinity: INTENT_SECTIONS,
    kind: 'jobIntent',
  },
  {
    concept: 'intent.roles',
    pathTemplate: '/jobIntent/roles',
    valueType: 'list',
    aliases: {
      zh: ['期望岗位', '意向岗位', '应聘岗位', '目标岗位', '期望职位'],
      en: ['desired role', 'target position'],
    },
    controlAffinity: LIST,
    sectionAffinity: INTENT_SECTIONS,
    kind: 'jobIntent',
  },
  {
    concept: 'intent.industries',
    pathTemplate: '/jobIntent/industries',
    valueType: 'list',
    aliases: { zh: ['期望行业', '意向行业'], en: ['preferred industry'] },
    controlAffinity: LIST,
    sectionAffinity: INTENT_SECTIONS,
    kind: 'jobIntent',
  },
  {
    concept: 'intent.salary',
    pathTemplate: '/jobIntent/salary',
    valueType: 'shortText',
    aliases: {
      zh: ['期望薪资', '薪资要求', '期望月薪', '期望年薪'],
      en: ['expected salary', 'salary expectation'],
    },
    controlAffinity: SHORT,
    sectionAffinity: INTENT_SECTIONS,
    kind: 'jobIntent',
  },
  {
    concept: 'intent.availableDate',
    pathTemplate: '/jobIntent/availableDate',
    valueType: 'date',
    aliases: {
      zh: ['到岗时间', '可到岗时间', '最快到岗'],
      en: ['available date', 'start availability'],
    },
    controlAffinity: DATE,
    sectionAffinity: INTENT_SECTIONS,
    kind: 'jobIntent',
  },
  {
    concept: 'intent.jobType',
    pathTemplate: '/jobIntent/jobType',
    valueType: 'enum',
    aliases: { zh: ['求职类型', '招聘类型', '应聘类型'], en: ['job type', 'employment type'] },
    controlAffinity: ENUM,
    sectionAffinity: INTENT_SECTIONS,
    kind: 'jobIntent',
  },
  {
    concept: 'intent.remote',
    pathTemplate: '/jobIntent/remote',
    valueType: 'boolean',
    aliases: {
      zh: ['是否接受远程', '远程办公', '接受远程'],
      en: ['remote work', 'open to remote'],
    },
    controlAffinity: BOOL,
    sectionAffinity: INTENT_SECTIONS,
    kind: 'jobIntent',
  },

  {
    concept: 'qa.selfEvaluation',
    pathTemplate: '/qaPairs/{i}/answer',
    valueType: 'longText',
    aliases: {
      zh: ['自我评价', '自我介绍', '个人评价', '自我描述'],
      en: ['self evaluation', 'about yourself'],
    },
    controlAffinity: LONG,
    kind: 'qa',
  },
  {
    concept: 'qa.strengths',
    pathTemplate: '/qaPairs/{i}/answer',
    valueType: 'longText',
    aliases: {
      zh: ['个人优势', '你的优势', '核心竞争力', '个人特长'],
      en: ['strengths', 'advantages'],
    },
    controlAffinity: LONG,
    kind: 'qa',
  },
  {
    concept: 'qa.motivation',
    pathTemplate: '/qaPairs/{i}/answer',
    valueType: 'longText',
    aliases: { zh: ['求职动机', '应聘理由', '为什么应聘'], en: ['motivation', 'why apply'] },
    controlAffinity: LONG,
    kind: 'qa',
  },
  {
    concept: 'qa.careerPlan',
    pathTemplate: '/qaPairs/{i}/answer',
    valueType: 'longText',
    aliases: { zh: ['职业规划', '未来规划', '职业目标'], en: ['career plan', 'career goal'] },
    controlAffinity: LONG,
    kind: 'qa',
  },
  {
    concept: 'qa.projectIntro',
    pathTemplate: '/qaPairs/{i}/answer',
    valueType: 'longText',
    aliases: { zh: ['项目介绍', '介绍你的项目', '项目经历介绍'], en: ['project introduction'] },
    controlAffinity: LONG,
    kind: 'qa',
  },
  {
    concept: 'qa.researchIntro',
    pathTemplate: '/qaPairs/{i}/answer',
    valueType: 'longText',
    aliases: { zh: ['科研经历', '科研介绍', '研究经历'], en: ['research experience'] },
    controlAffinity: LONG,
    kind: 'qa',
  },
  {
    concept: 'qa.whyCompany',
    pathTemplate: '/qaPairs/{i}/answer',
    valueType: 'longText',
    aliases: {
      zh: ['为什么选择我们', '对公司的了解', '选择我们公司的原因'],
      en: ['why our company'],
    },
    controlAffinity: LONG,
    kind: 'qa',
  },
  {
    concept: 'qa.hobby',
    pathTemplate: '/qaPairs/{i}/answer',
    valueType: 'longText',
    aliases: { zh: ['兴趣爱好', '业余爱好'], en: ['hobbies', 'interests'] },
    controlAffinity: LONG,
    kind: 'qa',
  },
];

export const CONCEPT_BY_ID: ReadonlyMap<string, ConceptDef> = new Map(
  CONCEPTS.map((concept) => [concept.concept, concept]),
);

/** autocomplete token → concept，用于 Tier1 最高权重规则。 */
export const AUTOCOMPLETE_TO_CONCEPT: ReadonlyMap<string, string[]> = (() => {
  const map = new Map<string, string[]>();
  for (const concept of CONCEPTS) {
    for (const token of concept.autocompleteTokens ?? []) {
      const normalized = token.toLowerCase();
      const list = map.get(normalized) ?? [];
      list.push(concept.concept);
      map.set(normalized, list);
    }
  }
  return map;
})();

export function conceptsByKind(kind: ConceptDef['kind']): ConceptDef[] {
  return CONCEPTS.filter((concept) => concept.kind === kind);
}

/** 区块名与亲和列表是否匹配（双向包含，最少 2 字）。 */
export function sectionMatches(section: string | null, affinities?: string[]): boolean {
  if (section === null || affinities === undefined || affinities.length === 0) {
    return false;
  }
  const normalized = section.replace(/\s+/g, '');
  if (normalized === '') {
    return false;
  }
  return affinities.some((affinity) => {
    const target = affinity.replace(/\s+/g, '');
    if (target.length < 2) {
      return false;
    }
    return normalized.includes(target) || target.includes(normalized);
  });
}
