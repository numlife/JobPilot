import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JobPilotDB } from '@/infra/db/database';
import { LearningRepository } from '@/infra/db/repositories/learning-repository';

let db: JobPilotDB;
let repo: LearningRepository;

beforeEach(async () => {
  db = new JobPilotDB('learning-test');
  await db.open();
  repo = new LearningRepository(db);
});

afterEach(async () => {
  await db.delete();
});

describe('站点学习', () => {
  it('命中 1 次不生效，2 次后进入映射', async () => {
    await repo.recordHit('jobs.example.com', '毕业院校', 'text', 'education.school');
    expect((await repo.lookup('jobs.example.com')).size).toBe(0);

    await repo.recordHit('jobs.example.com', '毕业院校', 'text', 'education.school');
    const map = await repo.lookup('jobs.example.com');
    expect(map.size).toBe(1);
    expect(map.get('学校|text')).toBe('education.school');
    expect((await repo.stats()).count).toBe(1);
  });

  it('不同站点互不影响', async () => {
    await repo.recordHit('a.example.com', '姓名', 'text', 'basics.fullName');
    await repo.recordHit('a.example.com', '姓名', 'text', 'basics.fullName');
    expect((await repo.lookup('b.example.com')).size).toBe(0);
    expect((await repo.lookup('a.example.com')).size).toBe(1);
  });

  it('权重随命中次数上升但不超过 0.99', async () => {
    let mapping = await repo.recordHit('a.example.com', '姓名', 'text', 'basics.fullName');
    for (let index = 0; index < 10; index += 1) {
      mapping = await repo.recordHit('a.example.com', '姓名', 'text', 'basics.fullName');
    }
    expect(mapping.weight).toBeLessThanOrEqual(0.99);
    expect(mapping.weight).toBeGreaterThan(0.9);
  });

  it('清空学习记录', async () => {
    await repo.recordHit('a.example.com', '姓名', 'text', 'basics.fullName');
    await repo.clear();
    expect((await repo.stats()).count).toBe(0);
  });
});
