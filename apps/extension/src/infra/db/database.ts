import Dexie, { type Table } from 'dexie';
import type { FieldMapping, FillRecord, FillSession } from '@/core/history/models';
import type {
  Award,
  BasicInfo,
  Certificate,
  Education,
  JobIntent,
  Profile,
  Project,
  QaPair,
  Skill,
  Work,
} from '@/core/profile/models';

export interface MetaEntry {
  key: string;
  value: unknown;
}

export interface AuditEntry {
  id: string;
  ts: number;
  action: string;
  target: string;
  result: 'ok' | 'error';
  meta?: Record<string, unknown>;
}

export class JobPilotDB extends Dexie {
  meta!: Table<MetaEntry, string>;
  profiles!: Table<Profile, string>;
  basics!: Table<BasicInfo, string>;
  educations!: Table<Education, string>;
  workExperiences!: Table<Work, string>;
  projects!: Table<Project, string>;
  skills!: Table<Skill, string>;
  certificates!: Table<Certificate, string>;
  awards!: Table<Award, string>;
  jobIntents!: Table<JobIntent, string>;
  qaPairs!: Table<QaPair, string>;
  auditLog!: Table<AuditEntry, string>;
  fills!: Table<FillSession, string>;
  fillRecords!: Table<FillRecord, string>;
  fieldMappings!: Table<FieldMapping, string>;

  constructor(name = 'jobpilot') {
    super(name);

    this.version(1).stores({
      meta: 'key',
      profiles: 'id, isDefault, archived, updatedAt, lastUsedAt, name',
      basics: 'id, profileId',
      educations: 'id, profileId, startDate, endDate',
      workExperiences: 'id, profileId, startDate, endDate',
      projects: 'id, profileId, startDate, endDate',
      skills: 'id, profileId, category, name',
      certificates: 'id, profileId, issueDate',
      awards: 'id, profileId, date',
      jobIntents: 'id, profileId',
      qaPairs: 'id, profileId, *tags, lastUsedAt',
      auditLog: 'id, ts, action',
    });

    // v2：填写历史与站点学习。历史只存哈希与元信息，不存明文值。
    this.version(2).stores({
      fills: 'id, profileId, host, startedAt, mode',
      fillRecords: 'id, sessionId, fieldId, host, state, createdAt',
      fieldMappings: 'id, hostPattern, labelSignature, concept, updatedAt',
    });
  }
}

export function openDatabase(name = 'jobpilot'): JobPilotDB {
  return new JobPilotDB(name);
}
