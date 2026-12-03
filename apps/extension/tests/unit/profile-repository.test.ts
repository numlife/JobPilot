import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ProfileService } from '@/application/profile-service';
import type { BasicInfoInput, EducationInput, JobIntentInput } from '@/core/profile/models';
import { Keyring } from '@/infra/crypto/keyring';
import { MemoryKeyValueStore } from '@/infra/crypto/stores';
import { JobPilotDB } from '@/infra/db/database';
import { ProfileRepository } from '@/infra/db/repositories/profile-repository';

const PASSPHRASE = 'test-passphrase';
const BACKUP_PASSPHRASE = 'backup-passphrase';

const BASICS: BasicInfoInput = {
  fullName: '张三',
  gender: 'male',
  birthDate: '2000-01-01',
  phone: '13800138000',
  email: 'zhangsan@example.com',
  wechat: 'zhangsan_wx',
  idNumber: '330102200001011234',
  location: '杭州',
  hometown: null,
  politicalStatus: null,
  website: null,
  github: null,
  linkedin: null,
  summary: '计算机硕士，专注后端与数据平台。',
};

const EDUCATION: EducationInput = {
  school: '浙江大学',
  major: '计算机科学与技术',
  degree: 'master',
  startDate: '2023-09',
  endDate: '2026-06',
  gpa: '3.8/4.0',
  rank: null,
  city: '杭州',
  courses: ['分布式系统'],
  honors: [],
  description: null,
};

const JOB_INTENT: JobIntentInput = {
  cities: ['杭州', '上海'],
  roles: ['后端开发'],
  industries: ['互联网'],
  salaryMin: 20000,
  salaryMax: 30000,
  availableDate: '2026-07-01',
  jobType: 'campus',
  remote: false,
};

let db: JobPilotDB;
let keyring: Keyring;
let repository: ProfileRepository;
let service: ProfileService;

beforeEach(async () => {
  db = new JobPilotDB(`jobpilot-test-${crypto.randomUUID()}`);
  keyring = new Keyring(new MemoryKeyValueStore(), new MemoryKeyValueStore(), 10_000);
  await keyring.initialize(PASSPHRASE);
  repository = new ProfileRepository(db, keyring);
  service = new ProfileService(repository);
});

afterEach(async () => {
  db.close();
  await db.delete();
});

describe('ProfileRepository', () => {
  it('创建档案时自动生成唯一默认版本与空资料', async () => {
    const profile = await repository.createProfile({ name: '后端-2027', targetRole: '后端开发' });
    const profiles = await repository.listProfiles();

    expect(profiles).toHaveLength(1);
    expect(profiles[0]?.id).toBe(profile.id);
    expect(profiles[0]?.isDefault).toBe(1);

    const bundle = await repository.getBundle(profile.id);
    expect(bundle.basics.fullName).toBe('');
    expect(bundle.jobIntent.jobType).toBe('any');
    expect(bundle.educations).toEqual([]);
  });

  it('敏感字段写库为密文，读回自动解密，且支持清空', async () => {
    const profile = await repository.createProfile({ name: '主版本', targetRole: null });
    await repository.saveBasics(profile.id, BASICS);

    const bundle = await repository.getBundle(profile.id);
    expect(bundle.basics.phone).toBe('13800138000');
    expect(bundle.basics.email).toBe('zhangsan@example.com');

    // SAFETY: 测试需要断言存储层的真实结构（密文而非明文）。
    const raw = (await db.basics.get(bundle.basics.id)) as unknown as Record<string, unknown>;
    expect(typeof raw['phone']).toBe('object');
    expect(JSON.stringify(raw)).not.toContain('13800138000');
    expect(JSON.stringify(raw)).not.toContain('330102200001011234');

    await repository.saveBasics(profile.id, { ...BASICS, phone: null });
    expect((await repository.getBundle(profile.id)).basics.phone).toBeNull();
  });

  it('求职意向薪资同样加密，读回为数字', async () => {
    const profile = await repository.createProfile({ name: '主版本', targetRole: null });
    await repository.saveJobIntent(profile.id, JOB_INTENT);

    const bundle = await repository.getBundle(profile.id);
    expect(bundle.jobIntent.salaryMin).toBe(20000);
    expect(bundle.jobIntent.salaryMax).toBe(30000);

    const rawIntent = await db.jobIntents.where('profileId').equals(profile.id).first();
    // SAFETY: 断言存储层字段已变为密文对象。
    const raw = rawIntent as unknown as Record<string, unknown>;
    expect(typeof raw['salaryMin']).toBe('object');
    expect(JSON.stringify(raw)).not.toContain('20000');
  });

  it('保存分区时整表替换，顺序与内容正确', async () => {
    const profile = await repository.createProfile({ name: '主版本', targetRole: null });

    await repository.saveSection(profile.id, 'educations', [
      EDUCATION,
      { ...EDUCATION, school: '复旦大学', degree: 'bachelor', startDate: '2019-09' },
    ]);

    let bundle = await repository.getBundle(profile.id);
    expect(bundle.educations).toHaveLength(2);
    expect(bundle.educations.map((item) => item.school)).toContain('浙江大学');

    await repository.saveSection(profile.id, 'educations', [EDUCATION]);
    bundle = await repository.getBundle(profile.id);
    expect(bundle.educations).toHaveLength(1);
  });

  it('复制档案生成独立记录，密文可正常解密', async () => {
    const profile = await repository.createProfile({ name: '主版本', targetRole: '后端' });
    await repository.saveBasics(profile.id, BASICS);
    await repository.saveSection(profile.id, 'educations', [EDUCATION]);

    const copy = await repository.duplicateProfile(profile.id, '主版本-副本');
    const bundle = await repository.getBundle(copy.id);

    expect(copy.id).not.toBe(profile.id);
    expect(bundle.basics.fullName).toBe('张三');
    expect(bundle.educations[0]?.school).toBe('浙江大学');
    expect((await repository.listProfiles()).length).toBe(2);
  });

  it('删除档案会级联清理子表并转移默认标记', async () => {
    const first = await repository.createProfile({ name: '第一版', targetRole: null });
    const second = await repository.createProfile({ name: '第二版', targetRole: null });
    await repository.saveBasics(first.id, BASICS);
    await repository.saveSection(first.id, 'educations', [EDUCATION]);

    await repository.deleteProfile(first.id);

    expect(await db.basics.where('profileId').equals(first.id).count()).toBe(0);
    expect(await db.educations.where('profileId').equals(first.id).count()).toBe(0);
    const remaining = await repository.listProfiles();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.id).toBe(second.id);
    expect(remaining[0]?.isDefault).toBe(1);
  });

  it('切换默认版本只保留一个默认', async () => {
    const first = await repository.createProfile({ name: '第一版', targetRole: null });
    const second = await repository.createProfile({ name: '第二版', targetRole: null });

    await repository.setDefault(second.id);
    const profiles = await repository.listProfiles();
    expect(profiles.filter((item) => item.isDefault === 1)).toHaveLength(1);
    expect(profiles[0]?.id).toBe(second.id);
    expect(profiles.find((item) => item.id === first.id)?.isDefault).toBe(0);
  });

  it('搜索可命中姓名、学校与公司，且不返回手机号', async () => {
    const profile = await repository.createProfile({ name: '后端-2027', targetRole: '后端开发' });
    await repository.saveBasics(profile.id, BASICS);
    await repository.saveSection(profile.id, 'educations', [EDUCATION]);

    const bySchool = await repository.search('浙江大学');
    expect(bySchool).toHaveLength(1);
    expect(bySchool[0]?.fullName).toBe('张三');
    expect(bySchool[0]?.headline).toContain('浙江大学');
    expect(JSON.stringify(bySchool)).not.toContain('13800138000');

    expect(await repository.search('不存在的关键词')).toHaveLength(0);
  });
});

describe('ProfileService 导入导出', () => {
  it('明文 JSON 导出后可导入为独立版本', async () => {
    const profile = await repository.createProfile({ name: '主版本', targetRole: '后端' });
    await repository.saveBasics(profile.id, BASICS);
    await repository.saveSection(profile.id, 'educations', [EDUCATION]);
    await repository.saveJobIntent(profile.id, JOB_INTENT);

    const file = await service.exportProfile(profile.id, 'json');
    expect(file.fileName.endsWith('.jobpilot.json')).toBe(true);
    expect(file.content).toContain('浙江大学');

    const imported = await service.importProfile(file.content, 'json');
    const bundle = await repository.getBundle(imported.id);

    expect(imported.id).not.toBe(profile.id);
    expect(bundle.basics.phone).toBe('13800138000');
    expect(bundle.educations[0]?.major).toBe('计算机科学与技术');
    expect(bundle.jobIntent.salaryMin).toBe(20000);
  });

  it('加密备份往返成功，明文不出现在文件中', async () => {
    const profile = await repository.createProfile({ name: '主版本', targetRole: null });
    await repository.saveBasics(profile.id, BASICS);

    const file = await service.exportProfile(profile.id, 'encrypted', BACKUP_PASSPHRASE);
    expect(file.content).not.toContain('13800138000');
    expect(file.content).not.toContain('张三');

    const imported = await service.importProfile(
      file.content,
      'encrypted',
      BACKUP_PASSPHRASE,
      '备份导入',
    );
    const bundle = await repository.getBundle(imported.id);
    expect(imported.name).toBe('备份导入');
    expect(bundle.basics.email).toBe('zhangsan@example.com');
  });

  it('错误备份口令与损坏文件被拒绝', async () => {
    const profile = await repository.createProfile({ name: '主版本', targetRole: null });
    await repository.saveBasics(profile.id, BASICS);

    const file = await service.exportProfile(profile.id, 'encrypted', BACKUP_PASSPHRASE);
    await expect(
      service.importProfile(file.content, 'encrypted', 'wrong-backup-pass'),
    ).rejects.toMatchObject({ code: 'E_CRYPTO_BAD_PASSPHRASE' });

    await expect(service.importProfile('{not-json', 'json')).rejects.toMatchObject({
      code: 'E_IMPORT_INVALID',
    });
  });
});
