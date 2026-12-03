import type { FieldDescriptor } from '@jobpilot/shared';
import { field } from './fields';

export interface LabeledField {
  field: FieldDescriptor;
  concept: string;
}

/**
 * 标注集：模拟中文网申表单的常见写法（含同义改写）。
 * 用于计算 Tier1+2 的 concept 准确率，避免调参靠感觉。
 */
const RAW: ReadonlyArray<{
  label: string;
  concept: string;
  section?: string;
  control?: FieldDescriptor['control'];
  context?: string;
}> = [
  { label: '姓名', concept: 'basics.fullName', section: '基本信息' },
  { label: '性别', concept: 'basics.gender', section: '基本信息', control: 'select' },
  { label: '出生日期', concept: 'basics.birthDate', section: '基本信息', control: 'date' },
  { label: '手机号码', concept: 'basics.phone', section: '基本信息' },
  { label: '电子邮箱', concept: 'basics.email', section: '基本信息' },
  { label: '微信号', concept: 'basics.wechat', section: '基本信息' },
  { label: '身份证号码', concept: 'basics.idNumber', section: '基本信息' },
  { label: '现居住地', concept: 'basics.location', section: '基本信息' },
  { label: '籍贯', concept: 'basics.hometown', section: '基本信息' },
  { label: '政治面貌', concept: 'basics.politicalStatus', section: '基本信息', control: 'select' },
  { label: '个人网站', concept: 'basics.website', section: '基本信息' },
  { label: '个人简介', concept: 'basics.summary', section: '基本信息', control: 'textarea' },
  { label: '毕业院校', concept: 'education.school', section: '教育经历' },
  { label: '所学专业', concept: 'education.major', section: '教育经历' },
  { label: '学历', concept: 'education.degree', section: '教育经历', control: 'select' },
  { label: '入学时间', concept: 'education.startDate', section: '教育经历', control: 'date' },
  { label: '毕业时间', concept: 'education.endDate', section: '教育经历', control: 'date' },
  { label: 'GPA', concept: 'education.gpa', section: '教育经历' },
  { label: '专业排名', concept: 'education.rank', section: '教育经历' },
  { label: '主修课程', concept: 'education.courses', section: '教育经历', control: 'textarea' },
  { label: '公司名称', concept: 'work.company', section: '工作经历' },
  { label: '所属部门', concept: 'work.department', section: '工作经历' },
  { label: '职位名称', concept: 'work.title', section: '工作经历' },
  { label: '工作地点', concept: 'work.city', section: '工作经历' },
  { label: '入职时间', concept: 'work.startDate', section: '工作经历', control: 'date' },
  { label: '工作内容', concept: 'work.description', section: '工作经历', control: 'textarea' },
  { label: '项目名称', concept: 'project.name', section: '项目经历' },
  { label: '担任角色', concept: 'project.role', section: '项目经历' },
  { label: '项目背景', concept: 'project.background', section: '项目经历', control: 'textarea' },
  { label: '项目成果', concept: 'project.achievements', section: '项目经历', control: 'textarea' },
  { label: '技能名称', concept: 'skill.name', section: '专业技能' },
  { label: '熟练程度', concept: 'skill.level', section: '专业技能', control: 'select' },
  { label: '证书名称', concept: 'certificate.name', section: '证书' },
  { label: '颁发机构', concept: 'certificate.issuer', section: '证书' },
  { label: '奖项名称', concept: 'award.name', section: '奖项' },
  { label: '期望城市', concept: 'intent.cities', section: '求职意向' },
  { label: '期望岗位', concept: 'intent.roles', section: '求职意向' },
  { label: '期望薪资', concept: 'intent.salary', section: '求职意向' },
  { label: '到岗时间', concept: 'intent.availableDate', section: '求职意向', control: 'date' },
  { label: '自我评价', concept: 'qa.selfEvaluation', control: 'textarea' },
  { label: '个人优势', concept: 'qa.strengths', control: 'textarea' },
  { label: '职业规划', concept: 'qa.careerPlan', control: 'textarea' },
  { label: '兴趣爱好', concept: 'qa.hobby', control: 'textarea' },
  { label: '为什么选择我们', concept: 'qa.whyCompany', control: 'textarea' },
  { label: '目前所在城市', concept: 'basics.location', section: '基本信息' },
  { label: '联系电话', concept: 'basics.phone', section: '基本信息' },
  { label: '出生年月日', concept: 'basics.birthDate', section: '基本信息', control: 'date' },
  { label: '就读院校', concept: 'education.school', section: '教育背景' },
  { label: '学位', concept: 'education.degree', section: '教育背景', control: 'select' },
  { label: '毕业日期', concept: 'education.endDate', section: '教育背景', control: 'date' },
  { label: '入职日期', concept: 'work.startDate', section: '工作经验', control: 'date' },
  { label: '离职日期', concept: 'work.endDate', section: '工作经验', control: 'date' },
  { label: '岗位名称', concept: 'work.title', section: '工作经验' },
  { label: '所在部门', concept: 'work.department', section: '工作经验' },
  {
    label: '项目职责描述',
    concept: 'project.responsibilities',
    section: '项目经验',
    control: 'textarea',
  },
  { label: '证书获得时间', concept: 'certificate.issueDate', section: '证书', control: 'date' },
  { label: '奖项等级', concept: 'award.level', section: '荣誉奖项', control: 'select' },
  { label: '期望工作地点', concept: 'intent.cities', section: '求职意向' },
  { label: '可入职时间', concept: 'intent.availableDate', section: '求职意向', control: 'date' },
  { label: '个人评价', concept: 'qa.selfEvaluation', control: 'textarea' },
  // 以下为「未见过的改写道法」，用于检验 Tier2 泛化，不为其追加词典别名。
  { label: '您目前常住的城市', concept: 'basics.location', section: '个人信息' },
  {
    label: '就读期间主修科目',
    concept: 'education.courses',
    section: '教育经历',
    control: 'textarea',
  },
  { label: '上一家公司的职务', concept: 'work.title', section: '工作经历' },
  {
    label: '在校期间获得过哪些奖励',
    concept: 'education.honors',
    section: '教育经历',
    control: 'textarea',
  },
  {
    label: '简述你的项目亮点',
    concept: 'project.achievements',
    section: '项目经历',
    control: 'textarea',
  },
  { label: '你选择我们的理由', concept: 'qa.whyCompany', control: 'textarea' },
  { label: '未来三到五年的发展方向', concept: 'qa.careerPlan', control: 'textarea' },
  { label: '你希望工作的城市', concept: 'intent.cities', section: '求职意向' },
  {
    label: '最快可以入职的时间',
    concept: 'intent.availableDate',
    section: '求职意向',
    control: 'date',
  },
  { label: '你平时有什么消遣', concept: 'qa.hobby', control: 'textarea' },
  {
    label: '请输入您的手机号码',
    concept: 'basics.phone',
    section: '联系方式',
    context: '用于接收面试通知',
  },
  {
    label: '最高学历',
    concept: 'education.degree',
    section: '教育背景',
    control: 'select',
  },
];

export const LABELED_FIELDS: LabeledField[] = RAW.map((item, index) => ({
  field: field(item.label, {
    index,
    section: item.section ?? null,
    control: item.control ?? 'text',
    context: item.context ?? null,
  }),
  concept: item.concept,
}));
