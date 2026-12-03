import { z } from 'zod';
import type { CapturedField } from '@/core/profile/capture';
import { CaptureSaveSchema } from '@/core/profile/capture';
import { captureKey, readCapturedResume, sealCapturedResume } from '../captured-resume-store';
import {
  AwardInputSchema,
  BasicInfoInputSchema,
  CertificateInputSchema,
  EducationInputSchema,
  JobIntentInputSchema,
  ProfileBundleSchema,
  ProfileCreateSchema,
  ProfileExportSchema,
  ProfileMetaInputSchema,
  ProfileSchema,
  ProjectInputSchema,
  QaPairInputSchema,
  SkillInputSchema,
  WorkInputSchema,
  type BasicInfo,
  type BasicInfoInput,
  type JobIntent,
  type JobIntentInput,
  type Profile,
  type ProfileBundle,
  type ProfileCreate,
  type ProfileExport,
  type ProfileSection,
  type ProfileMetaInput,
} from '@/core/profile/models';
import { AppError } from '@/core/shared/errors';
import { openRecord, sealRecord } from '@/infra/crypto/field-cipher';
import type { Keyring } from '@/infra/crypto/keyring';
import type { JobPilotDB } from '../database';

const ENTITY_KEYS = ['id', 'profileId', 'createdAt', 'updatedAt'] as const;

const EMPTY_BASICS: BasicInfoInput = {
  fullName: '',
  gender: null,
  birthDate: null,
  phone: null,
  email: null,
  wechat: null,
  idNumber: null,
  location: null,
  hometown: null,
  politicalStatus: null,
  website: null,
  github: null,
  linkedin: null,
  summary: null,
};

const EMPTY_JOB_INTENT: JobIntentInput = {
  cities: [],
  roles: [],
  industries: [],
  salaryMin: null,
  salaryMax: null,
  availableDate: null,
  jobType: 'any',
  remote: null,
};

function stripEntityFields(value: object): Record<string, unknown> {
  const clone: Record<string, unknown> = { ...value };
  for (const key of ENTITY_KEYS) {
    delete clone[key];
  }
  return clone;
}

interface SafeParser<T> {
  safeParse(value: unknown): { success: true; data: T } | { success: false; error: z.ZodError };
}

function parseOrCorrupt<T>(schema: SafeParser<T>, value: unknown, label: string): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new AppError('E_DATA_CORRUPT', `${label} 数据损坏`, {
      details: { issues: parsed.error.issues.map((issue) => issue.path.join('.') || 'root') },
    });
  }
  return parsed.data;
}

export interface ProfileSearchResult {
  profile: Profile;
  fullName: string;
  headline: string;
}

export class ProfileRepository {
  constructor(
    private readonly db: JobPilotDB,
    private readonly keyring: Keyring,
  ) {}

  async countProfiles(): Promise<number> {
    return this.db.profiles.count();
  }

  async listProfiles(includeArchived = false): Promise<Profile[]> {
    const rows = await this.db.profiles.toArray();
    const parsed = rows.map((row) => parseOrCorrupt(ProfileSchema, row, '档案'));
    return parsed
      .filter((profile) => includeArchived || profile.archived === 0)
      .sort((left, right) => {
        if (left.isDefault !== right.isDefault) {
          return right.isDefault - left.isDefault;
        }
        return right.updatedAt - left.updatedAt;
      });
  }

  async getProfile(id: string): Promise<Profile> {
    const row = await this.db.profiles.get(id);
    if (row === undefined) {
      throw new AppError('E_PROFILE_NOT_FOUND', '资料版本不存在');
    }
    return parseOrCorrupt(ProfileSchema, row, '档案');
  }

  async getBundle(id: string): Promise<ProfileBundle> {
    const profile = await this.getProfile(id);
    const [
      basics,
      educations,
      workExperiences,
      projects,
      skills,
      certificates,
      awards,
      jobIntent,
      qaPairs,
    ] = await Promise.all([
      this.db.basics.where('profileId').equals(id).first(),
      this.db.educations.where('profileId').equals(id).toArray(),
      this.db.workExperiences.where('profileId').equals(id).toArray(),
      this.db.projects.where('profileId').equals(id).toArray(),
      this.db.skills.where('profileId').equals(id).toArray(),
      this.db.certificates.where('profileId').equals(id).toArray(),
      this.db.awards.where('profileId').equals(id).toArray(),
      this.db.jobIntents.where('profileId').equals(id).first(),
      this.db.qaPairs.where('profileId').equals(id).toArray(),
    ]);

    if (basics === undefined || jobIntent === undefined) {
      throw new AppError('E_DATA_CORRUPT', '档案缺少基本信息或求职意向');
    }

    const key = await this.keyring.getKey();
    const [openedBasics, openedIntent] = await Promise.all([
      openRecord('basics', basics, key),
      openRecord('jobIntents', jobIntent, key),
    ]);

    return ProfileBundleSchema.parse({
      profile,
      capturedFields: await readCapturedResume(this.db, id, this.keyring),
      basics: openedBasics,
      educations: educations.sort((left, right) =>
        (right.startDate ?? '').localeCompare(left.startDate ?? ''),
      ),
      workExperiences: workExperiences.sort((left, right) =>
        (right.startDate ?? '').localeCompare(left.startDate ?? ''),
      ),
      projects,
      skills,
      certificates,
      awards,
      jobIntent: openedIntent,
      qaPairs,
    });
  }

  async createCapturedProfile(name: string, fields: CapturedField[]): Promise<Profile> {
    const input = CaptureSaveSchema.parse({ name, fields });
    const profileId = crypto.randomUUID();
    const snapshot = await sealCapturedResume(profileId, input.fields, this.keyring);
    return this.db.transaction(
      'rw',
      [this.db.profiles, this.db.basics, this.db.jobIntents, this.db.meta],
      async () => {
        const profile = await this.createProfile({ name: input.name, targetRole: null }, profileId);
        await this.db.meta.put(snapshot);
        return profile;
      },
    );
  }

  async createProfile(input: ProfileCreate, id = crypto.randomUUID()): Promise<Profile> {
    const parsed = ProfileCreateSchema.parse(input);
    const now = Date.now();
    const count = await this.db.profiles.count();

    const profile: Profile = {
      id,
      name: parsed.name,
      targetRole: parsed.targetRole,
      isDefault: count === 0 ? 1 : 0,
      archived: 0,
      createdAt: now,
      updatedAt: now,
      lastUsedAt: null,
    };

    const basics: BasicInfo = {
      id: crypto.randomUUID(),
      profileId: profile.id,
      ...EMPTY_BASICS,
      createdAt: now,
      updatedAt: now,
    };

    const jobIntent: JobIntent = {
      id: crypto.randomUUID(),
      profileId: profile.id,
      ...EMPTY_JOB_INTENT,
      createdAt: now,
      updatedAt: now,
    };

    await this.db.transaction(
      'rw',
      this.db.profiles,
      this.db.basics,
      this.db.jobIntents,
      async () => {
        await this.db.profiles.add(profile);
        await this.db.basics.add(basics);
        await this.db.jobIntents.add(jobIntent);
      },
    );

    return profile;
  }

  async updateProfileMeta(id: string, input: ProfileMetaInput): Promise<Profile> {
    const parsed = ProfileMetaInputSchema.parse(input);
    const existing = await this.getProfile(id);
    const updated: Profile = { ...existing, ...parsed, updatedAt: Date.now() };
    await this.db.profiles.put(updated);
    return updated;
  }

  async setDefault(id: string): Promise<void> {
    await this.getProfile(id);
    await this.db.transaction('rw', this.db.profiles, async () => {
      await this.db.profiles.toCollection().modify({ isDefault: 0 });
      await this.db.profiles.update(id, { isDefault: 1, updatedAt: Date.now() });
    });
  }

  async deleteProfile(id: string): Promise<void> {
    const profile = await this.getProfile(id);

    await this.db.transaction(
      'rw',
      [
        this.db.profiles,
        this.db.basics,
        this.db.educations,
        this.db.workExperiences,
        this.db.projects,
        this.db.skills,
        this.db.certificates,
        this.db.awards,
        this.db.jobIntents,
        this.db.qaPairs,
        this.db.meta,
      ],
      async () => {
        await Promise.all([
          this.db.basics.where('profileId').equals(id).delete(),
          this.db.educations.where('profileId').equals(id).delete(),
          this.db.workExperiences.where('profileId').equals(id).delete(),
          this.db.projects.where('profileId').equals(id).delete(),
          this.db.skills.where('profileId').equals(id).delete(),
          this.db.certificates.where('profileId').equals(id).delete(),
          this.db.awards.where('profileId').equals(id).delete(),
          this.db.qaPairs.where('profileId').equals(id).delete(),
        ]);
        await this.db.jobIntents.where('profileId').equals(id).delete();
        await this.db.profiles.delete(id);
        await this.db.meta.delete(captureKey(id));

        if (profile.isDefault === 1) {
          const next = await this.db.profiles.orderBy('updatedAt').last();
          if (next !== undefined) {
            await this.db.profiles.update(next.id, { isDefault: 1 });
          }
        }
      },
    );
  }

  async duplicateProfile(id: string, name: string): Promise<Profile> {
    const source = await this.getBundle(id);
    const created = await this.createProfile({
      name,
      targetRole: source.profile.targetRole,
    });

    await this.saveBasics(created.id, BasicInfoInputSchema.parse(stripEntityFields(source.basics)));
    await this.saveJobIntent(
      created.id,
      JobIntentInputSchema.parse(stripEntityFields(source.jobIntent)),
    );
    await this.saveSection(
      created.id,
      'educations',
      source.educations.map((item) => EducationInputSchema.parse(stripEntityFields(item))),
    );
    await this.saveSection(
      created.id,
      'workExperiences',
      source.workExperiences.map((item) => WorkInputSchema.parse(stripEntityFields(item))),
    );
    await this.saveSection(
      created.id,
      'projects',
      source.projects.map((item) => ProjectInputSchema.parse(stripEntityFields(item))),
    );
    await this.saveSection(
      created.id,
      'skills',
      source.skills.map((item) => SkillInputSchema.parse(stripEntityFields(item))),
    );
    await this.saveSection(
      created.id,
      'certificates',
      source.certificates.map((item) => CertificateInputSchema.parse(stripEntityFields(item))),
    );
    await this.saveSection(
      created.id,
      'awards',
      source.awards.map((item) => AwardInputSchema.parse(stripEntityFields(item))),
    );
    await this.saveSection(
      created.id,
      'qaPairs',
      source.qaPairs.map((item) => QaPairInputSchema.parse(stripEntityFields(item))),
    );

    await this.copyCapture(created.id, source.capturedFields);
    return created;
  }

  private async copyCapture(id: string, fields: CapturedField[] | undefined): Promise<void> {
    if (fields !== undefined && fields.length > 0) {
      await this.db.meta.put(await sealCapturedResume(id, fields, this.keyring));
    }
  }

  async saveBasics(profileId: string, input: BasicInfoInput): Promise<void> {
    const parsed = BasicInfoInputSchema.parse(input);
    const key = await this.keyring.getKey();
    const now = Date.now();
    const existing = await this.db.basics.where('profileId').equals(profileId).first();

    const record: BasicInfo = {
      id: existing?.id ?? crypto.randomUUID(),
      profileId,
      ...parsed,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    const sealed = await sealRecord('basics', record, key);
    await this.db.transaction('rw', this.db.basics, this.db.profiles, async () => {
      await this.db.basics.put(sealed);
      await this.db.profiles.update(profileId, { updatedAt: now, lastUsedAt: now });
    });
  }

  async saveJobIntent(profileId: string, input: JobIntentInput): Promise<void> {
    const parsed = JobIntentInputSchema.parse(input);
    const key = await this.keyring.getKey();
    const now = Date.now();
    const existing = await this.db.jobIntents.where('profileId').equals(profileId).first();

    const record: JobIntent = {
      id: existing?.id ?? crypto.randomUUID(),
      profileId,
      ...parsed,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    const sealed = await sealRecord('jobIntents', record, key);
    await this.db.transaction('rw', this.db.jobIntents, this.db.profiles, async () => {
      await this.db.jobIntents.put(sealed);
      await this.db.profiles.update(profileId, { updatedAt: now, lastUsedAt: now });
    });
  }

  async saveSection(profileId: string, section: ProfileSection, inputs: unknown[]): Promise<void> {
    const now = Date.now();
    const stamp = { profileId, createdAt: now, updatedAt: now };

    switch (section) {
      case 'educations': {
        const rows = z
          .array(EducationInputSchema)
          .parse(inputs)
          .map((item) => ({ ...item, ...stamp, id: crypto.randomUUID() }));
        await this.db.transaction('rw', this.db.educations, this.db.profiles, async () => {
          await this.db.educations.where('profileId').equals(profileId).delete();
          await this.db.educations.bulkAdd(rows);
          await this.db.profiles.update(profileId, { updatedAt: now, lastUsedAt: now });
        });
        return;
      }
      case 'workExperiences': {
        const rows = z
          .array(WorkInputSchema)
          .parse(inputs)
          .map((item) => ({ ...item, ...stamp, id: crypto.randomUUID() }));
        await this.db.transaction('rw', this.db.workExperiences, this.db.profiles, async () => {
          await this.db.workExperiences.where('profileId').equals(profileId).delete();
          await this.db.workExperiences.bulkAdd(rows);
          await this.db.profiles.update(profileId, { updatedAt: now, lastUsedAt: now });
        });
        return;
      }
      case 'projects': {
        const rows = z
          .array(ProjectInputSchema)
          .parse(inputs)
          .map((item) => ({ ...item, ...stamp, id: crypto.randomUUID() }));
        await this.db.transaction('rw', this.db.projects, this.db.profiles, async () => {
          await this.db.projects.where('profileId').equals(profileId).delete();
          await this.db.projects.bulkAdd(rows);
          await this.db.profiles.update(profileId, { updatedAt: now, lastUsedAt: now });
        });
        return;
      }
      case 'skills': {
        const rows = z
          .array(SkillInputSchema)
          .parse(inputs)
          .map((item) => ({ ...item, ...stamp, id: crypto.randomUUID() }));
        await this.db.transaction('rw', this.db.skills, this.db.profiles, async () => {
          await this.db.skills.where('profileId').equals(profileId).delete();
          await this.db.skills.bulkAdd(rows);
          await this.db.profiles.update(profileId, { updatedAt: now, lastUsedAt: now });
        });
        return;
      }
      case 'certificates': {
        const rows = z
          .array(CertificateInputSchema)
          .parse(inputs)
          .map((item) => ({ ...item, ...stamp, id: crypto.randomUUID() }));
        await this.db.transaction('rw', this.db.certificates, this.db.profiles, async () => {
          await this.db.certificates.where('profileId').equals(profileId).delete();
          await this.db.certificates.bulkAdd(rows);
          await this.db.profiles.update(profileId, { updatedAt: now, lastUsedAt: now });
        });
        return;
      }
      case 'awards': {
        const rows = z
          .array(AwardInputSchema)
          .parse(inputs)
          .map((item) => ({ ...item, ...stamp, id: crypto.randomUUID() }));
        await this.db.transaction('rw', this.db.awards, this.db.profiles, async () => {
          await this.db.awards.where('profileId').equals(profileId).delete();
          await this.db.awards.bulkAdd(rows);
          await this.db.profiles.update(profileId, { updatedAt: now, lastUsedAt: now });
        });
        return;
      }
      case 'qaPairs': {
        const rows = z
          .array(QaPairInputSchema)
          .parse(inputs)
          .map((item) => ({ ...item, ...stamp, id: crypto.randomUUID() }));
        await this.db.transaction('rw', this.db.qaPairs, this.db.profiles, async () => {
          await this.db.qaPairs.where('profileId').equals(profileId).delete();
          await this.db.qaPairs.bulkAdd(rows);
          await this.db.profiles.update(profileId, { updatedAt: now, lastUsedAt: now });
        });
        return;
      }
      default: {
        throw new AppError('E_INVALID_REQUEST', `未知的资料分区: ${section}`);
      }
    }
  }

  async exportBundle(id: string): Promise<ProfileExport> {
    const bundle = await this.getBundle(id);
    return ProfileExportSchema.parse({
      format: 'jobpilot-profile',
      version: 1,
      exportedAt: Date.now(),
      bundle,
    });
  }

  async importBundle(payload: ProfileExport, name?: string): Promise<Profile> {
    const created = await this.createProfile({
      name: name ?? `${payload.bundle.profile.name}（导入）`,
      targetRole: payload.bundle.profile.targetRole,
    });

    await this.saveBasics(
      created.id,
      BasicInfoInputSchema.parse(stripEntityFields(payload.bundle.basics)),
    );
    await this.saveJobIntent(
      created.id,
      JobIntentInputSchema.parse(stripEntityFields(payload.bundle.jobIntent)),
    );
    await this.saveSection(
      created.id,
      'educations',
      payload.bundle.educations.map((item) => EducationInputSchema.parse(stripEntityFields(item))),
    );
    await this.saveSection(
      created.id,
      'workExperiences',
      payload.bundle.workExperiences.map((item) => WorkInputSchema.parse(stripEntityFields(item))),
    );
    await this.saveSection(
      created.id,
      'projects',
      payload.bundle.projects.map((item) => ProjectInputSchema.parse(stripEntityFields(item))),
    );
    await this.saveSection(
      created.id,
      'skills',
      payload.bundle.skills.map((item) => SkillInputSchema.parse(stripEntityFields(item))),
    );
    await this.saveSection(
      created.id,
      'certificates',
      payload.bundle.certificates.map((item) =>
        CertificateInputSchema.parse(stripEntityFields(item)),
      ),
    );
    await this.saveSection(
      created.id,
      'awards',
      payload.bundle.awards.map((item) => AwardInputSchema.parse(stripEntityFields(item))),
    );
    await this.saveSection(
      created.id,
      'qaPairs',
      payload.bundle.qaPairs.map((item) => QaPairInputSchema.parse(stripEntityFields(item))),
    );

    await this.copyCapture(created.id, payload.bundle.capturedFields);
    return created;
  }

  async search(query: string): Promise<ProfileSearchResult[]> {
    const keyword = query.trim().toLowerCase();
    const profiles = await this.listProfiles();
    if (keyword === '') {
      return profiles.map((profile) => ({
        profile,
        fullName: '',
        headline: profile.targetRole ?? '',
      }));
    }

    const key = await this.keyring.getKey();
    const results: ProfileSearchResult[] = [];

    for (const profile of profiles) {
      const basicsRow = await this.db.basics.where('profileId').equals(profile.id).first();
      if (basicsRow === undefined) {
        continue;
      }
      const basics = await openRecord('basics', basicsRow, key);
      const schools = await this.db.educations.where('profileId').equals(profile.id).toArray();
      const companies = await this.db.workExperiences
        .where('profileId')
        .equals(profile.id)
        .toArray();

      const haystack = [
        profile.name,
        profile.targetRole ?? '',
        basics.fullName,
        basics.location ?? '',
        ...schools.map((item) => `${item.school} ${item.major}`),
        ...companies.map((item) => `${item.company} ${item.title}`),
      ]
        .join(' ')
        .toLowerCase();

      if (haystack.includes(keyword)) {
        results.push({
          profile,
          fullName: basics.fullName,
          headline: [basics.location, schools[0]?.school ?? companies[0]?.company]
            .filter((value): value is string => typeof value === 'string' && value !== '')
            .join(' · '),
        });
      }
    }

    return results;
  }
}
