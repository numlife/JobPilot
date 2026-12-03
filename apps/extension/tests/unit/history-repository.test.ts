import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FillAction, FillReport } from '@/core/filling/schema';
import { JobPilotDB } from '@/infra/db/database';
import { HistoryRepository } from '@/infra/db/repositories/history-repository';

const URL = 'https://jobs.example.com/apply/123?token=secret#name=张三';
const ACTIONS: FillAction[] = [
  {
    fieldId: 'f_test0001',
    label: '手机号码',
    control: 'text',
    concept: 'basics.phone',
    values: ['13800138000'],
    display: '13800138000',
    confidence: 0.96,
    edited: false,
    evidencePath: '基本信息 › 手机',
  },
  {
    fieldId: 'f_test0002',
    label: '毕业院校',
    control: 'text',
    concept: 'education.school',
    values: ['浙江大学'],
    display: '浙江大学',
    confidence: 0.9,
    edited: true,
    evidencePath: '教育经历 › 浙江大学 › 学校',
  },
];

function report(): FillReport {
  return {
    tabId: 7,
    url: URL,
    filledAt: 1_700_000_100_000,
    kind: 'fill',
    world: 'main',
    results: [
      {
        fieldId: 'f_test0001',
        label: '手机号码',
        state: 'verified',
        expected: '13800138000',
        actual: '13800138000',
        reason: null,
        attempts: 1,
        truncated: false,
        strategy: 'native-setter',
      },
      {
        fieldId: 'f_test0002',
        label: '毕业院校',
        state: 'verified',
        expected: '浙江大学',
        actual: '浙江大学',
        reason: null,
        attempts: 1,
        truncated: false,
        strategy: 'native-setter',
      },
    ],
    summary: {
      total: 2,
      verified: 2,
      mismatch: 0,
      skipped: 0,
      failed: 0,
      unsupported: 0,
      durationMs: 120,
    },
    undo: null,
  };
}

let db: JobPilotDB;
let repo: HistoryRepository;

beforeEach(async () => {
  db = new JobPilotDB('history-test');
  await db.open();
  repo = new HistoryRepository(db);
});

afterEach(async () => {
  await db.delete();
});

describe('历史记录', () => {
  it('写入会话与字段快照，且不含明文值', async () => {
    const session = await repo.record(report(), { profileId: '', actions: ACTIONS });
    expect(session.host).toBe('jobs.example.com');
    expect(session.path).toBe('/apply/123');
    expect(session.verified).toBe(2);

    const detail = await repo.detail(session.id);
    expect(detail.records).toHaveLength(2);
    expect(detail.records[0]?.valueHash).toHaveLength(16);
    expect(detail.records[1]?.edited).toBe(true);

    const serialized = JSON.stringify(await repo.exportAll());
    expect(serialized).not.toContain('13800138000');
    expect(serialized).not.toContain('token=secret');
    expect(serialized).not.toContain('张三');
  });

  it('列表按时间倒序', async () => {
    await repo.record(report(), { profileId: '', actions: ACTIONS });
    const second = report();
    second.filledAt = 1_700_000_200_000;
    await repo.record(second, { profileId: '', actions: ACTIONS });

    const list = await repo.list();
    expect(list).toHaveLength(2);
    expect(list[0]?.finishedAt ?? 0).toBeGreaterThan(list[1]?.finishedAt ?? 0);
  });

  it('删除与清空', async () => {
    const first = await repo.record(report(), { profileId: '', actions: ACTIONS });
    await repo.record(report(), { profileId: '', actions: ACTIONS });

    await repo.remove(first.id);
    expect(await repo.list()).toHaveLength(1);
    expect((await repo.detail(first.id)).records).toHaveLength(0);

    await repo.clear();
    expect(await repo.list()).toHaveLength(0);
    expect(await db.fillRecords.count()).toBe(0);
  });

  it('按保留期清理', async () => {
    const old = report();
    old.filledAt = Date.now() - 200 * 24 * 60 * 60 * 1000;
    const session = await repo.record(old, { profileId: '', actions: ACTIONS });

    const removed = await repo.purge(90);
    expect(removed).toBe(1);
    expect((await repo.detail(session.id)).session).toBeNull();
  });

  it('统计成功字段与最近时间', async () => {
    await repo.record(report(), { profileId: '', actions: ACTIONS });
    const stats = await repo.stats();
    expect(stats.sessions).toBe(1);
    expect(stats.verified).toBe(2);
    expect(stats.lastFilledAt).toBe(1_700_000_100_000);
  });
});
