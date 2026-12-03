import { z } from 'zod';
import { CapturedFieldsSchema } from './capture';

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const monthSchema = z.string().regex(MONTH_PATTERN, '日期格式应为 YYYY-MM').nullable();
const shortText = (max: number) => z.string().max(max).nullable();
const textList = (maxItems: number, maxChars: number) =>
  z.array(z.string().max(maxChars)).max(maxItems);

export const GENDERS = ['male', 'female', 'other', 'undisclosed'] as const;
export const GENDER_LABELS: Record<(typeof GENDERS)[number], string> = {
  male: '男',
  female: '女',
  other: '其他',
  undisclosed: '不便透露',
};
export const GenderSchema = z.enum(GENDERS);
export type Gender = z.infer<typeof GenderSchema>;

export const DEGREES = ['highSchool', 'associate', 'bachelor', 'master', 'phd', 'other'] as const;
export const DEGREE_LABELS: Record<(typeof DEGREES)[number], string> = {
  highSchool: '高中及以下',
  associate: '大专',
  bachelor: '本科',
  master: '硕士',
  phd: '博士',
  other: '其他',
};
export const DegreeSchema = z.enum(DEGREES);
export type Degree = z.infer<typeof DegreeSchema>;

export const EMPLOYMENT_TYPES = ['fullTime', 'intern', 'partTime', 'freelance'] as const;
export const EMPLOYMENT_LABELS: Record<(typeof EMPLOYMENT_TYPES)[number], string> = {
  fullTime: '全职',
  intern: '实习',
  partTime: '兼职',
  freelance: '自由职业',
};
export const EmploymentTypeSchema = z.enum(EMPLOYMENT_TYPES);
export type EmploymentType = z.infer<typeof EmploymentTypeSchema>;

export const JOB_TYPES = ['campus', 'social', 'intern', 'any'] as const;
export const JOB_TYPE_LABELS: Record<(typeof JOB_TYPES)[number], string> = {
  campus: '校招',
  social: '社招',
  intern: '实习',
  any: '不限',
};
export const JobTypeSchema = z.enum(JOB_TYPES);

export const BasicInfoInputSchema = z
  .object({
    fullName: z.string().max(60),
    gender: GenderSchema.nullable(),
    birthDate: z.iso.date().nullable(),
    phone: z
      .string()
      .min(6)
      .max(30)
      .regex(/^[+()\d\s-]+$/, '手机号只能包含数字、空格、+ - ( )')
      .nullable(),
    email: z.email().max(120).nullable(),
    wechat: shortText(60),
    idNumber: shortText(30),
    location: shortText(80),
    hometown: shortText(80),
    politicalStatus: shortText(40),
    website: z.url().max(300).nullable(),
    github: z.url().max(300).nullable(),
    linkedin: z.url().max(300).nullable(),
    summary: shortText(2000),
  })
  .strict();

export type BasicInfoInput = z.infer<typeof BasicInfoInputSchema>;

export const EducationInputSchema = z
  .object({
    school: z.string().min(1, '请填写学校名称').max(120),
    major: z.string().max(120),
    degree: DegreeSchema,
    startDate: monthSchema,
    endDate: monthSchema,
    gpa: shortText(20),
    rank: shortText(40),
    city: shortText(60),
    courses: textList(30, 60),
    honors: textList(20, 120),
    description: shortText(1000),
  })
  .strict()
  .refine(
    (value) =>
      value.startDate === null || value.endDate === null || value.startDate <= value.endDate,
    { message: '结束时间不能早于开始时间', path: ['endDate'] },
  );

export type EducationInput = z.infer<typeof EducationInputSchema>;

export const WorkInputSchema = z
  .object({
    company: z.string().min(1, '请填写公司名称').max(120),
    department: z.string().max(80),
    title: z.string().max(80),
    employmentType: EmploymentTypeSchema,
    city: shortText(60),
    startDate: monthSchema,
    endDate: monthSchema,
    description: shortText(2000),
    achievements: textList(10, 200),
    techStack: textList(20, 40),
  })
  .strict()
  .refine(
    (value) =>
      value.startDate === null || value.endDate === null || value.startDate <= value.endDate,
    { message: '结束时间不能早于开始时间', path: ['endDate'] },
  );

export type WorkInput = z.infer<typeof WorkInputSchema>;

export const ProjectInputSchema = z
  .object({
    name: z.string().min(1, '请填写项目名称').max(120),
    role: z.string().max(80),
    startDate: monthSchema,
    endDate: monthSchema,
    background: shortText(1000),
    responsibilities: textList(10, 200),
    achievements: textList(10, 200),
    techStack: textList(20, 40),
    links: z.array(z.url().max(300)).max(5),
  })
  .strict()
  .refine(
    (value) =>
      value.startDate === null || value.endDate === null || value.startDate <= value.endDate,
    { message: '结束时间不能早于开始时间', path: ['endDate'] },
  );

export type ProjectInput = z.infer<typeof ProjectInputSchema>;

export const SkillInputSchema = z
  .object({
    category: z.string().max(40),
    name: z.string().min(1, '请填写技能名称').max(60),
    level: z.number().int().min(1).max(5),
    years: z.number().min(0).max(50).nullable(),
    evidence: shortText(200),
  })
  .strict();

export type SkillInput = z.infer<typeof SkillInputSchema>;

export const CertificateInputSchema = z
  .object({
    name: z.string().min(1, '请填写证书名称').max(120),
    issuer: z.string().max(120),
    issueDate: monthSchema,
    expireDate: monthSchema,
    score: shortText(40),
    credentialId: shortText(80),
  })
  .strict();

export type CertificateInput = z.infer<typeof CertificateInputSchema>;

export const AwardInputSchema = z
  .object({
    name: z.string().min(1, '请填写奖项名称').max(120),
    level: z.string().max(60),
    date: monthSchema,
    description: shortText(500),
  })
  .strict();

export type AwardInput = z.infer<typeof AwardInputSchema>;

export const JobIntentInputSchema = z
  .object({
    cities: textList(10, 40),
    roles: textList(10, 60),
    industries: textList(10, 60),
    salaryMin: z.number().min(0).max(10_000_000).nullable(),
    salaryMax: z.number().min(0).max(10_000_000).nullable(),
    availableDate: z.iso.date().nullable(),
    jobType: JobTypeSchema,
    remote: z.boolean().nullable(),
  })
  .strict()
  .refine(
    (value) =>
      value.salaryMin === null || value.salaryMax === null || value.salaryMin <= value.salaryMax,
    { message: '期望薪资下限不能高于上限', path: ['salaryMax'] },
  );

export type JobIntentInput = z.infer<typeof JobIntentInputSchema>;

export const QaPairInputSchema = z
  .object({
    question: z.string().min(1, '请填写问题').max(500),
    answer: z.string().max(5000),
    tags: textList(10, 30),
    maxChars: z.number().int().min(1).max(5000).nullable(),
  })
  .strict();

export type QaPairInput = z.infer<typeof QaPairInputSchema>;

export const PROFILE_SECTIONS = [
  'educations',
  'workExperiences',
  'projects',
  'skills',
  'certificates',
  'awards',
  'qaPairs',
] as const;

export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

export const ProfileCreateSchema = z
  .object({
    name: z.string().min(1, '请填写版本名称').max(80),
    targetRole: z.string().max(80).nullable(),
  })
  .strict();

export type ProfileCreate = z.infer<typeof ProfileCreateSchema>;

export const ProfileMetaInputSchema = z
  .object({
    name: z.string().min(1).max(80),
    targetRole: z.string().max(80).nullable(),
  })
  .strict();

export type ProfileMetaInput = z.infer<typeof ProfileMetaInputSchema>;

export const DefaultFlagSchema = z.union([z.literal(0), z.literal(1)]);

export const ProfileSchema = z
  .object({
    id: z.uuid(),
    name: z.string().min(1).max(80),
    targetRole: z.string().max(80).nullable(),
    isDefault: DefaultFlagSchema,
    archived: DefaultFlagSchema,
    createdAt: z.number().int().min(0),
    updatedAt: z.number().int().min(0),
    lastUsedAt: z.number().int().min(0).nullable(),
  })
  .strict();

export type Profile = z.infer<typeof ProfileSchema>;

export const BasicInfoSchema = BasicInfoInputSchema.extend({
  id: z.uuid(),
  profileId: z.uuid(),
  createdAt: z.number().int().min(0),
  updatedAt: z.number().int().min(0),
}).strict();

export const EducationSchema = EducationInputSchema.and(
  z.object({
    id: z.uuid(),
    profileId: z.uuid(),
    createdAt: z.number().int().min(0),
    updatedAt: z.number().int().min(0),
  }),
);

export const WorkSchema = WorkInputSchema.and(
  z.object({
    id: z.uuid(),
    profileId: z.uuid(),
    createdAt: z.number().int().min(0),
    updatedAt: z.number().int().min(0),
  }),
);

export const ProjectSchema = ProjectInputSchema.and(
  z.object({
    id: z.uuid(),
    profileId: z.uuid(),
    createdAt: z.number().int().min(0),
    updatedAt: z.number().int().min(0),
  }),
);

export const SkillSchema = SkillInputSchema.and(
  z.object({
    id: z.uuid(),
    profileId: z.uuid(),
    createdAt: z.number().int().min(0),
    updatedAt: z.number().int().min(0),
  }),
);

export const CertificateSchema = CertificateInputSchema.and(
  z.object({
    id: z.uuid(),
    profileId: z.uuid(),
    createdAt: z.number().int().min(0),
    updatedAt: z.number().int().min(0),
  }),
);

export const AwardSchema = AwardInputSchema.and(
  z.object({
    id: z.uuid(),
    profileId: z.uuid(),
    createdAt: z.number().int().min(0),
    updatedAt: z.number().int().min(0),
  }),
);

export const JobIntentSchema = JobIntentInputSchema.and(
  z.object({
    id: z.uuid(),
    profileId: z.uuid(),
    createdAt: z.number().int().min(0),
    updatedAt: z.number().int().min(0),
  }),
);

export const QaPairSchema = QaPairInputSchema.and(
  z.object({
    id: z.uuid(),
    profileId: z.uuid(),
    createdAt: z.number().int().min(0),
    updatedAt: z.number().int().min(0),
  }),
);

export type BasicInfo = z.infer<typeof BasicInfoSchema>;
export type Education = z.infer<typeof EducationSchema>;
export type Work = z.infer<typeof WorkSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type Skill = z.infer<typeof SkillSchema>;
export type Certificate = z.infer<typeof CertificateSchema>;
export type Award = z.infer<typeof AwardSchema>;
export type JobIntent = z.infer<typeof JobIntentSchema>;
export type QaPair = z.infer<typeof QaPairSchema>;

export const ProfileBundleSchema = z
  .object({
    capturedFields: CapturedFieldsSchema.optional(),
    profile: ProfileSchema,
    basics: BasicInfoSchema,
    educations: z.array(EducationSchema),
    workExperiences: z.array(WorkSchema),
    projects: z.array(ProjectSchema),
    skills: z.array(SkillSchema),
    certificates: z.array(CertificateSchema),
    awards: z.array(AwardSchema),
    jobIntent: JobIntentSchema,
    qaPairs: z.array(QaPairSchema),
  })
  .strict();

export type ProfileBundle = z.infer<typeof ProfileBundleSchema>;

export const ProfileExportSchema = z
  .object({
    format: z.literal('jobpilot-profile'),
    version: z.literal(1),
    exportedAt: z.number().int().min(0),
    bundle: ProfileBundleSchema,
  })
  .strict();

export type ProfileExport = z.infer<typeof ProfileExportSchema>;

export const BACKUP_FORMAT = 'jobpilot-backup' as const;

export const BackupEnvelopeSchema = z
  .object({
    format: z.literal(BACKUP_FORMAT),
    version: z.literal(1),
    createdAt: z.number().int().min(0),
    kdf: z
      .object({
        name: z.literal('PBKDF2-SHA256'),
        salt: z.string().min(1),
        iterations: z.number().int().min(10_000),
      })
      .strict(),
    cipher: z
      .object({
        name: z.literal('AES-GCM'),
        iv: z.string().min(1),
        ciphertext: z.string().min(1),
      })
      .strict(),
  })
  .strict();

export type BackupEnvelope = z.infer<typeof BackupEnvelopeSchema>;
