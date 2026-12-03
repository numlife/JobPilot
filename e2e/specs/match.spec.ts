import { expect, test } from '@playwright/test';
import { callBackground, findTabId, seedProfile } from '../helpers/extension-api';
import { launchExtension } from '../helpers/extension';
import { startFixtureServer } from '../helpers/server';

interface MatchPayload {
  ok?: boolean;
  data?: {
    matches: Array<{
      label: string;
      concept: string | null;
      confidence: number;
      values: Array<{ display: string; path: string }>;
    }>;
    summary: {
      total: number;
      matched: number;
      highConfidence: number;
      needsReview: number;
      unmatched: number;
      aiUsed: boolean;
      degraded: boolean;
    };
  };
  error?: { code?: string; message?: string };
}

test('扫描后本地匹配表单字段并展示依据', async () => {
  const server = await startFixtureServer();
  const session = await launchExtension();

  try {
    const dashboard = await session.context.newPage();
    await dashboard.goto(session.url('dashboard.html'));
    await seedProfile(dashboard);

    const formPage = await session.context.newPage();
    const formUrl = `${server.url}/native-form.html`;
    await formPage.goto(formUrl);
    await formPage.waitForLoadState('domcontentloaded');
    const tabId = await findTabId(dashboard, formUrl);

    const response = (await callBackground(dashboard, 'match.run', { tabId })) as MatchPayload;
    expect(response.ok, response.error?.message ?? 'match failed').toBe(true);

    const data = response.data;
    expect(data).toBeDefined();
    const matches = data?.matches ?? [];
    const byLabel = (label: string) => matches.find((match) => match.label === label);

    const name = byLabel('姓名');
    expect(name?.concept).toBe('basics.fullName');
    expect(name?.values[0]?.display).toBe('张三');
    expect(name?.values[0]?.path).toContain('姓名');

    const email = byLabel('邮箱');
    expect(email?.concept).toBe('basics.email');
    expect(email?.values[0]?.display).toBe('zhangsan@example.com');

    const degree = byLabel('最高学历');
    expect(degree?.concept).toBe('education.degree');
    expect(degree?.values[0]?.display).toBe('硕士');
    expect(degree?.values[0]?.path).toContain('学历');

    expect(data?.summary.matched).toBeGreaterThanOrEqual(4);

    await dashboard.goto(session.url('dashboard.html#/match'));
    await expect(dashboard.getByRole('heading', { name: '智能匹配', level: 1 })).toBeVisible({
      timeout: 15_000,
    });
    await expect(dashboard.getByText('张三', { exact: true }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(dashboard.getByText('13800138000', { exact: true }).first()).toBeVisible();
    await expect(dashboard.getByText('仅本地规则').first()).toBeVisible();
  } finally {
    await session.dispose();
    await server.close();
  }
});

test('资料库锁定时匹配被拒绝', async () => {
  const server = await startFixtureServer();
  const session = await launchExtension();

  try {
    const dashboard = await session.context.newPage();
    await dashboard.goto(session.url('dashboard.html'));
    await seedProfile(dashboard);

    const formPage = await session.context.newPage();
    const formUrl = `${server.url}/native-form.html`;
    await formPage.goto(formUrl);
    const tabId = await findTabId(dashboard, formUrl);

    const locked = await callBackground(dashboard, 'security.lock');
    expect(locked.ok).toBe(true);

    const response = (await callBackground(dashboard, 'match.run', { tabId })) as MatchPayload;
    expect(response.ok).toBe(false);
    expect(response.error?.code).toBe('E_CRYPTO_LOCKED');
  } finally {
    await session.dispose();
    await server.close();
  }
});
