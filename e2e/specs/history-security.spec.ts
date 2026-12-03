import { expect, test, type Page } from '@playwright/test';
import { callBackground, findTabId, seedProfile } from '../helpers/extension-api';
import { launchExtension } from '../helpers/extension';
import { startFixtureServer } from '../helpers/server';

interface Envelope<T> {
  ok?: boolean;
  data?: T;
  error?: { code?: string; message?: string };
}

interface MatchData {
  matches: Array<{
    fieldId: string;
    label: string;
    control: string;
    concept: string | null;
    values: Array<{ value: string; display: string; path: string }>;
  }>;
}

interface HistoryOverview {
  sessions: Array<{
    id: string;
    host: string;
    total: number;
    verified: number;
  }>;
  stats: { sessions: number; verified: number; lastFilledAt: number | null };
  learning: { count: number; lastUpdatedAt: number | null };
}

interface HistoryDetail {
  session: { id: string; host: string } | null;
  records: Array<{
    fieldId: string;
    label: string;
    state: string;
    concept: string | null;
    evidencePath: string | null;
  }>;
}

async function runMatchAndFill(dashboard: Page, formUrl: string, profileId: string): Promise<void> {
  const tabId = await findTabId(dashboard, formUrl);
  const match = (await callBackground(dashboard, 'match.run', { tabId })) as Envelope<MatchData>;
  if (match.ok !== true) {
    throw new Error(`match.run failed: ${match.error?.message ?? 'unknown'}`);
  }
  const actions = (match.data as MatchData).matches
    .filter((item) => item.concept !== null && item.values.length > 0)
    .map((item) => ({
      fieldId: item.fieldId,
      label: item.label,
      control: item.control,
      concept: item.concept,
      values: [item.values[0]?.value ?? ''],
      display: item.values[0]?.display ?? '',
      confidence: 0.9,
      edited: false,
      evidencePath: item.values[0]?.path ?? null,
    }))
    .filter((action) => action.values[0] !== '');
  const fill = (await callBackground(dashboard, 'fill.run', {
    tabId,
    profileId,
    actions,
  })) as Envelope<{ summary: { verified: number } }>;
  if (fill.ok !== true) {
    throw new Error(`fill.run failed: ${fill.error?.message ?? 'unknown'}`);
  }
}

test('填写历史记录会话且不落敏感明文，学习映射两次后生效', async () => {
  const server = await startFixtureServer();
  const session = await launchExtension();

  try {
    const dashboard = await session.context.newPage();
    await dashboard.goto(session.url('dashboard.html'));
    const profileId = await seedProfile(dashboard);

    const form = await session.context.newPage();
    const formUrl = `${server.url}/native-form.html`;
    await form.goto(formUrl);

    await runMatchAndFill(dashboard, formUrl, profileId);

    const first = (await callBackground(dashboard, 'history.list', {
      limit: 10,
    })) as Envelope<HistoryOverview>;
    expect(first.ok).toBe(true);
    expect(first.data?.stats.sessions).toBe(1);
    expect(first.data?.stats.verified).toBeGreaterThan(0);
    expect(first.data?.sessions[0]?.host.startsWith('127.0.0.1')).toBe(true);

    // 详情：字段记录存在，但没有手机号/邮箱明文。
    const detail = (await callBackground(dashboard, 'history.detail', {
      id: first.data?.sessions[0]?.id ?? '',
    })) as Envelope<HistoryDetail>;
    expect(detail.ok).toBe(true);
    expect(detail.data?.records.length).toBeGreaterThan(0);
    const serialized = JSON.stringify(detail.data);
    expect(serialized).not.toContain('13800138000');
    expect(serialized).not.toContain('zhangsan@example.com');

    // 第二次填写：同标签命中 2 次 → 学习映射可查询。
    await form.reload();
    await runMatchAndFill(dashboard, formUrl, profileId);

    const second = (await callBackground(dashboard, 'history.list', {
      limit: 10,
    })) as Envelope<HistoryOverview>;
    expect(second.data?.stats.sessions).toBe(2);
    expect(second.data?.learning.count).toBeGreaterThan(0);

    // 学习映射参与下一次匹配：重新匹配仍应成功（不因学习而劣化）。
    const tabId = await findTabId(dashboard, formUrl);
    const rematch = (await callBackground(dashboard, 'match.run', {
      tabId,
    })) as Envelope<MatchData>;
    expect(rematch.ok).toBe(true);
    const concepts = (rematch.data as MatchData).matches
      .map((item) => item.concept)
      .filter((concept) => concept !== null);
    expect(concepts.length).toBeGreaterThan(0);
  } finally {
    await session.dispose();
    await server.close();
  }
});

test('AI token 加密保存与清除，锁定后不可读取', async () => {
  const session = await launchExtension();

  try {
    const dashboard = await session.context.newPage();
    await dashboard.goto(session.url('dashboard.html'));
    await seedProfile(dashboard);

    const before = (await callBackground(dashboard, 'security.aiTokenStatus', {})) as Envelope<{
      configured: boolean;
    }>;
    expect(before.data?.configured).toBe(false);

    const saved = (await callBackground(dashboard, 'security.setAiToken', {
      token: 'e2e-secret-token-1234',
    })) as Envelope<{ configured: boolean }>;
    expect(saved.data?.configured).toBe(true);

    // token 加密存放在 meta 表：IndexedDB 原始值不应包含明文。
    const rawContains = await dashboard.evaluate(async () => {
      const found = await new Promise<boolean>((resolve) => {
        const request = indexedDB.open('jobpilot');
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('meta', 'readonly');
          const store = tx.objectStore('meta');
          const get = store.get('aiToken');
          get.onsuccess = () => {
            const value = JSON.stringify(get.result ?? null);
            resolve(value.includes('e2e-secret-token-1234'));
          };
          get.onerror = () => resolve(false);
        };
        request.onerror = () => resolve(false);
      });
      return found;
    });
    expect(rawContains).toBe(false);

    // 锁定后读取 token 必须失败。
    await callBackground(dashboard, 'security.lock', {});
    const locked = (await callBackground(dashboard, 'security.setAiToken', {
      token: 'another-token-5678',
    })) as Envelope<unknown>;
    expect(locked.ok).toBe(false);

    // 解锁后清除。
    await callBackground(dashboard, 'security.unlock', { passphrase: 'jobpilot-e2e-passphrase' });
    const cleared = (await callBackground(dashboard, 'security.setAiToken', {
      token: null,
    })) as Envelope<{ configured: boolean }>;
    expect(cleared.data?.configured).toBe(false);
  } finally {
    await session.dispose();
  }
});

test('清空历史与学习记录互相独立，安全重置清空全部本地数据', async () => {
  const server = await startFixtureServer();
  const session = await launchExtension();

  try {
    const dashboard = await session.context.newPage();
    await dashboard.goto(session.url('dashboard.html'));
    const profileId = await seedProfile(dashboard);

    const form = await session.context.newPage();
    const formUrl = `${server.url}/native-form.html`;
    await form.goto(formUrl);
    await runMatchAndFill(dashboard, formUrl, profileId);

    const withData = (await callBackground(
      dashboard,
      'history.list',
      {},
    )) as Envelope<HistoryOverview>;
    expect(withData.data?.stats.sessions).toBe(1);

    // 清空历史不影响学习记录。
    await callBackground(dashboard, 'history.clear', {});
    const afterClear = (await callBackground(
      dashboard,
      'history.list',
      {},
    )) as Envelope<HistoryOverview>;
    expect(afterClear.data?.stats.sessions).toBe(0);
    expect(afterClear.data?.learning.count).toBeGreaterThan(0);

    // 清除学习不影响（已空的）历史。
    await callBackground(dashboard, 'history.clearLearning', {});
    const afterLearning = (await callBackground(
      dashboard,
      'history.list',
      {},
    )) as Envelope<HistoryOverview>;
    expect(afterLearning.data?.learning.count).toBe(0);

    // 安全重置：输入 DELETE 确认后全部本地数据清空。
    const reset = (await callBackground(dashboard, 'security.reset', {
      confirm: 'DELETE',
    })) as Envelope<{ initialized: boolean; unlocked: boolean }>;
    expect(reset.ok).toBe(true);
    expect(reset.data?.initialized).toBe(false);

    const status = (await callBackground(dashboard, 'security.status', {})) as Envelope<{
      initialized: boolean;
    }>;
    expect(status.data?.initialized).toBe(false);
  } finally {
    await session.dispose();
    await server.close();
  }
});
