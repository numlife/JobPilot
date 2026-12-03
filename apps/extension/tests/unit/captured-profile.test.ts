import { EvidenceItemSchema } from '@jobpilot/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ProfileService } from '@/application/profile-service';
import {
  CaptureSaveSchema,
  suggestCaptureConcept,
  type CapturedField,
} from '@/core/profile/capture';
import { computeCompleteness } from '@/core/profile/completeness';
import { matchFieldsLocally } from '@/core/matching/pipeline';
import { Keyring } from '@/infra/crypto/keyring';
import { MemoryKeyValueStore } from '@/infra/crypto/stores';
import { JobPilotDB } from '@/infra/db/database';
import { captureKey } from '@/infra/db/captured-resume-store';
import { ProfileRepository } from '@/infra/db/repositories/profile-repository';
import { field } from '../fixtures/fields';

let db: JobPilotDB;
let keyring: Keyring;
let repository: ProfileRepository;
let service: ProfileService;
const captured: CapturedField[] = [
  {
    id: 'source-phone',
    label: '手机号',
    section: '基本信息',
    concept: 'basics.phone',
    value: '13800000000',
  },
  {
    id: 'source-email',
    label: '邮箱',
    section: '基本信息',
    concept: 'basics.email',
    value: 'sample@example.com',
  },
  {
    id: 'source-school1',
    label: '学校',
    section: '教育经历一',
    concept: 'education.school',
    value: '示例大学甲',
  },
  {
    id: 'source-school2',
    label: '学校',
    section: '教育经历二',
    concept: 'education.school',
    value: '示例大学乙',
  },
  {
    id: 'source-school3',
    label: '学校',
    section: '教育经历三',
    concept: 'education.school',
    value: '示例大学丙',
  },
  {
    id: 'source-misc',
    label: '其他资料',
    section: null,
    concept: null,
    value: '仅在本机保留的其他资料',
  },
];

beforeEach(async () => {
  db = new JobPilotDB(`jobpilot-capture-${crypto.randomUUID()}`);
  keyring = new Keyring(new MemoryKeyValueStore(), new MemoryKeyValueStore(), 10_000);
  await keyring.initialize('capture-test-passphrase');
  repository = new ProfileRepository(db, keyring);
  service = new ProfileService(repository);
});
afterEach(async () => {
  db.close();
  await db.delete();
});

describe('采集资料保存与跨网站复用', () => {
  it('保存为独立加密版本，跨字段别名匹配；发给 AI 的证据不含采集原文', async () => {
    const profile = await service.createCapturedProfile('采集版本', captured);
    const bundle = await service.getBundle(profile.id);
    expect(bundle.capturedFields).toEqual(captured);
    const raw = JSON.stringify(await db.meta.get(captureKey(profile.id)));
    for (const item of captured) expect(raw).not.toContain(item.value);
    const result = matchFieldsLocally({
      profile: bundle,
      fields: [
        field('联系电话'),
        field('电子邮件', { index: 1 }),
        field('毕业院校', { index: 2, section: '教育经历' }),
      ],
      thresholds: { autoSelectThreshold: 0.85, minShowThreshold: 0.5 },
    });
    expect(result.matches[0]?.values[0]?.value).toBe('13800000000');
    expect(result.matches[1]?.values[0]?.value).toBe('sample@example.com');
    expect(result.matches[2]?.values.map((item) => item.value)).toEqual([
      '示例大学甲',
      '示例大学乙',
      '示例大学丙',
    ]);
    expect(result.matches[2]?.ambiguous).toBe(true);
    expect(computeCompleteness(bundle).score).toBeGreaterThanOrEqual(10);
    expect(result.evidence.every((item) => EvidenceItemSchema.safeParse(item).success)).toBe(true);
    const ai = JSON.stringify(result.evidence);
    for (const item of captured) expect(ai).not.toContain(item.value);
  });

  it('加密备份、导入、复制均保留采集字段，删除只清除对应版本', async () => {
    const created = await service.createCapturedProfile('源版本', captured);
    const copy = await service.duplicateProfile(created.id, '复制版本');
    const file = await service.exportProfile(created.id, 'encrypted', 'backup-test-passphrase');
    expect(file.content).not.toContain('sample@example.com');
    const imported = await service.importProfile(
      file.content,
      'encrypted',
      'backup-test-passphrase',
    );
    expect((await service.getBundle(copy.id)).capturedFields).toEqual(captured);
    expect((await service.getBundle(imported.id)).capturedFields).toEqual(captured);
    await service.deleteProfile(created.id);
    expect(await db.meta.get(captureKey(created.id))).toBeUndefined();
    expect((await service.getBundle(copy.id)).capturedFields).toEqual(captured);
  });

  it('锁定时拒绝采集保存与读取，不留下半成品版本', async () => {
    const profile = await service.createCapturedProfile('已保存版本', captured);
    await keyring.lock();
    await expect(service.createCapturedProfile('不应创建', captured)).rejects.toMatchObject({
      code: 'E_CRYPTO_LOCKED',
    });
    await expect(service.getBundle(profile.id)).rejects.toMatchObject({ code: 'E_CRYPTO_LOCKED' });
    expect(await repository.countProfiles()).toBe(1);
  });

  it('快照写入失败时事务回滚，原有版本不受影响', async () => {
    const existing = await service.createProfile({ name: '原有资料', targetRole: null });
    db.meta.hook('creating', () => {
      throw new Error('simulated-storage-error');
    });
    await expect(service.createCapturedProfile('失败版本', captured)).rejects.toThrow(
      'simulated-storage-error',
    );
    expect((await repository.listProfiles()).map((item) => item.id)).toEqual([existing.id]);
  });

  it('拒绝未知归类、空集合、重复 ID 与过量内容', () => {
    expect(CaptureSaveSchema.safeParse({ name: '测试', fields: [] }).success).toBe(false);
    expect(
      CaptureSaveSchema.safeParse({
        name: '测试',
        fields: [{ ...captured[0], concept: 'invalid.concept' }],
      }).success,
    ).toBe(false);
    expect(
      CaptureSaveSchema.safeParse({ name: '测试', fields: [captured[0], captured[0]] }).success,
    ).toBe(false);
    expect(
      CaptureSaveSchema.safeParse({
        name: '测试',
        fields: [{ ...captured[0], value: '超'.repeat(5001) }],
      }).success,
    ).toBe(false);
  });

  it('依照标签和区块归类，不为陌生字段猜测用途', () => {
    expect(suggestCaptureConcept(field('手机号码', { autocomplete: 'tel' }))).toBe('basics.phone');
    expect(suggestCaptureConcept(field('学校', { section: '教育经历' }))).toBe('education.school');
    expect(suggestCaptureConcept(field('没有明确语义的项目'))).toBeNull();
  });

  it('旧版资料没有采集快照时仍可读取和导出', async () => {
    const profile = await service.createProfile({ name: '旧版资料', targetRole: null });
    expect((await service.getBundle(profile.id)).capturedFields).toEqual([]);
    expect((await service.exportProfile(profile.id, 'json')).content).toContain('jobpilot-profile');
  });
});
