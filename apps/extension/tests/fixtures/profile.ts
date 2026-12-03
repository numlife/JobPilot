import type {
  BasicInfo,
  Education,
  JobIntent,
  Profile,
  ProfileBundle,
  Project,
  QaPair,
  Skill,
  Work,
} from '@/core/profile/models';

let counter = 0;
function id(prefix: string): string {
  counter += 1;
  return `${prefix}-0000-4000-8000-${String(counter).padStart(12, '0')}`;
}

const now = 1_700_000_000_000;

function base() {
  return { createdAt: now, updatedAt: now };
}

export function sampleProfileBundle(): ProfileBundle {
  const profile: Profile = {
    id: '11111111-1111-4111-8111-111111111111',
    name: '后端开发-2027 届',
    targetRole: '后端开发工程师',
    isDefault: 1,
    archived: 0,
    createdAt: now,
    updatedAt: now,
    lastUsedAt: null,
  };

  const basics: BasicInfo = {
    id: id('basics'),
    profileId: profile.id,
    fullName: '张三',
    gender: 'male',
    birthDate: '2002-05-18',
    phone: '13800138000',
    email: 'zhangsan@example.com',
    wechat: 'zhangsan_wx',
    idNumber: null,
    location: '浙江省杭州市',
    hometown: '江苏省南京市',
    politicalStatus: '中共党员',
    website: 'https://zhangsan.dev',
    github: 'https://github.com/zhangsan',
    linkedin: null,
    summary: '五年后端开发经验，专注高并发与分布式系统。',
    ...base(),
  };

  const educations: Education[] = [
    {
      id: id('edu'),
      profileId: profile.id,
      school: '浙江大学',
      major: '计算机科学与技术',
      degree: 'master',
      startDate: '2023-09',
      endDate: '2026-06',
      gpa: '3.9/4.0',
      rank: '前 5%',
      city: '杭州',
      courses: ['分布式系统', '数据库系统'],
      honors: ['国家奖学金'],
      description: '研究方向为分布式存储。',
      ...base(),
    },
    {
      id: id('edu'),
      profileId: profile.id,
      school: '南京大学',
      major: '软件工程',
      degree: 'bachelor',
      startDate: '2019-09',
      endDate: '2023-06',
      gpa: '3.8/4.0',
      rank: '前 10%',
      city: '南京',
      courses: ['操作系统', '计算机网络'],
      honors: [],
      description: null,
      ...base(),
    },
  ];

  const workExperiences: Work[] = [
    {
      id: id('work'),
      profileId: profile.id,
      company: '字节跳动',
      department: '基础架构',
      title: '后端开发实习生',
      employmentType: 'intern',
      city: '北京',
      startDate: '2025-06',
      endDate: '2025-09',
      description: '负责服务治理平台的接口开发与性能优化。',
      achievements: ['接口 P99 降低 40%'],
      techStack: ['Go', 'Kubernetes'],
      ...base(),
    },
  ];

  const projects: Project[] = [
    {
      id: id('proj'),
      profileId: profile.id,
      name: '分布式任务调度平台',
      role: '核心开发',
      startDate: '2024-03',
      endDate: '2024-12',
      background: '解决离线任务调度延迟高的问题。',
      responsibilities: ['设计调度器', '实现故障转移'],
      achievements: ['调度延迟降低 60%'],
      techStack: ['Go', 'etcd'],
      links: ['https://github.com/zhangsan/scheduler'],
      ...base(),
    },
  ];

  const skills: Skill[] = [
    {
      id: id('skill'),
      profileId: profile.id,
      category: '编程语言',
      name: 'Go',
      level: 5,
      years: 4,
      evidence: '生产环境服务开发',
      ...base(),
    },
    {
      id: id('skill'),
      profileId: profile.id,
      category: '编程语言',
      name: 'Python',
      level: 4,
      years: 3,
      evidence: '数据管道与脚本',
      ...base(),
    },
  ];

  const jobIntent: JobIntent = {
    id: id('intent'),
    profileId: profile.id,
    cities: ['杭州', '上海'],
    roles: ['后端开发工程师'],
    industries: ['互联网'],
    salaryMin: 20000,
    salaryMax: 30000,
    availableDate: '2027-07-01',
    jobType: 'campus',
    remote: true,
    ...base(),
  };

  const qaPairs: QaPair[] = [
    {
      id: id('qa'),
      profileId: profile.id,
      question: '请介绍一下你自己',
      answer: '我是浙江大学计算机专业的硕士应届生，专注分布式系统。',
      tags: ['自我介绍'],
      maxChars: 300,
      ...base(),
    },
    {
      id: id('qa'),
      profileId: profile.id,
      question: '你的职业规划是什么',
      answer: '希望在三年内成为后端架构方向的核心工程师。',
      tags: ['职业规划'],
      maxChars: 300,
      ...base(),
    },
  ];

  return {
    profile,
    basics,
    educations,
    workExperiences,
    projects,
    skills,
    certificates: [],
    awards: [],
    jobIntent,
    qaPairs,
  };
}
