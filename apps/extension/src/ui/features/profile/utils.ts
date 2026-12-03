import { useState } from 'react';
import { AppError } from '@/core/shared/errors';
import type {
  AwardInput,
  CertificateInput,
  EducationInput,
  ProjectInput,
  QaPairInput,
  SkillInput,
  WorkInput,
} from '@/core/profile/models';
import type { SaveState } from '@/ui/features/profile/components/SectionShell';

interface Parser<T> {
  parse(value: unknown): T;
}

const ENTITY_KEYS = ['id', 'profileId', 'createdAt', 'updatedAt'] as const;

/** 去掉实体字段后，用输入 schema 重新解析，得到可编辑的纯输入对象。 */
export function toInput<T>(parser: Parser<T>, item: object): T {
  const clone: Record<string, unknown> = { ...item };
  for (const key of ENTITY_KEYS) {
    delete clone[key];
  }
  return parser.parse(clone);
}

export function parseList(value: string): string[] {
  return value
    .split(/[,，\n]/)
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

export function formatList(values: string[]): string {
  return values.join('，');
}

export function nullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

export function numberOrNull(value: string): number | null {
  if (value.trim() === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function useSaveAction(onSaved: () => void): {
  state: SaveState;
  error: string | null;
  run: (action: () => Promise<unknown>) => Promise<void>;
  markDirty: () => void;
} {
  const [state, setState] = useState<SaveState>('idle');
  const [error, setError] = useState<string | null>(null);

  const markDirty = () => {
    setState('idle');
    setError(null);
  };

  const run = async (action: () => Promise<unknown>) => {
    setState('saving');
    setError(null);
    try {
      await action();
      setState('saved');
      onSaved();
    } catch (caught) {
      setState('error');
      setError(caught instanceof AppError ? caught.message : '保存失败');
    }
  };

  return { state, error, run, markDirty };
}

export const EMPTY_EDUCATION: EducationInput = {
  school: '',
  major: '',
  degree: 'bachelor',
  startDate: null,
  endDate: null,
  gpa: null,
  rank: null,
  city: null,
  courses: [],
  honors: [],
  description: null,
};

export const EMPTY_WORK: WorkInput = {
  company: '',
  department: '',
  title: '',
  employmentType: 'fullTime',
  city: null,
  startDate: null,
  endDate: null,
  description: null,
  achievements: [],
  techStack: [],
};

export const EMPTY_PROJECT: ProjectInput = {
  name: '',
  role: '',
  startDate: null,
  endDate: null,
  background: null,
  responsibilities: [],
  achievements: [],
  techStack: [],
  links: [],
};

export const EMPTY_SKILL: SkillInput = {
  category: '',
  name: '',
  level: 3,
  years: null,
  evidence: null,
};

export const EMPTY_CERTIFICATE: CertificateInput = {
  name: '',
  issuer: '',
  issueDate: null,
  expireDate: null,
  score: null,
  credentialId: null,
};

export const EMPTY_AWARD: AwardInput = {
  name: '',
  level: '',
  date: null,
  description: null,
};

export const EMPTY_QA: QaPairInput = {
  question: '',
  answer: '',
  tags: [],
  maxChars: null,
};
