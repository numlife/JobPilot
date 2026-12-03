import type { ProfileBundle } from './models';

export interface CompletenessResult {
  score: number;
  missing: string[];
}

/**
 * 资料完整度只用于引导用户补全，不参与匹配评分。
 * 权重合计 100，缺失项按字段维度给出可读提示。
 */
export function computeCompleteness(bundle: ProfileBundle): CompletenessResult {
  let score = 0;
  const missing: string[] = [];
  const { basics, educations, workExperiences, projects, skills, jobIntent, qaPairs } = bundle;

  const captured = new Set(
    (bundle.capturedFields ?? [])
      .filter((field) => field.concept !== null && field.value.trim() !== '')
      .map((field) => field.concept),
  );
  const hasCaptured = (...concepts: string[]): boolean =>
    concepts.some((concept) => captured.has(concept));

  if (hasCaptured('basics.fullName') || basics.fullName.trim() !== '') score += 8;
  else missing.push('姓名');
  if (hasCaptured('basics.phone') || basics.phone !== null) score += 5;
  else missing.push('手机号');
  if (hasCaptured('basics.email') || basics.email !== null) score += 5;
  else missing.push('邮箱');
  if (hasCaptured('basics.location') || basics.location !== null) score += 4;
  else missing.push('现居地');
  if (hasCaptured('basics.birthDate') || basics.birthDate !== null) score += 3;
  else missing.push('出生日期');
  if (hasCaptured('basics.idNumber') || basics.idNumber !== null) score += 2;
  else missing.push('证件号');
  if (hasCaptured('basics.summary') || (basics.summary !== null && basics.summary.trim() !== ''))
    score += 3;
  else missing.push('个人简介');

  const educationComplete = educations.some(
    (item) => item.school.trim() !== '' && item.major.trim() !== '',
  );
  if (educationComplete || (hasCaptured('education.school') && hasCaptured('education.major')))
    score += 20;
  else missing.push('教育经历');

  const hasWork = workExperiences.length > 0 || hasCaptured('work.company');
  const hasProject = projects.length > 0 || hasCaptured('project.name');
  if (hasWork) score += 10;
  if (hasProject) score += 10;
  if (!hasWork && !hasProject) missing.push('工作或项目经历');

  if (skills.length >= 3) score += 15;
  else if (skills.length > 0 || hasCaptured('skill.name')) score += 8;
  else missing.push('专业技能');

  if (
    hasCaptured('intent.cities', 'intent.roles') ||
    jobIntent.cities.length > 0 ||
    jobIntent.roles.length > 0
  )
    score += 6;
  else missing.push('求职意向');

  if (hasCaptured('intent.salary') || jobIntent.salaryMin !== null || jobIntent.salaryMax !== null)
    score += 4;
  else missing.push('期望薪资');

  if (qaPairs.length > 0 || [...captured].some((concept) => concept?.startsWith('qa.'))) score += 5;
  else missing.push('常见问答');

  return { score: Math.min(100, score), missing };
}
