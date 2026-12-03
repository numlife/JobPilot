import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { callBackground, findTabId, seedProfile } from '../helpers/extension-api';
import { launchExtension } from '../helpers/extension';
import { startFixtureServer } from '../helpers/server';

/**
 * Edge 实机验证：使用本机安装的 Microsoft Edge（channel: 'msedge'）加载
 * edge-mv3 产物，跑通「资料 → 扫描 → 匹配 → 填写 → 历史」核心链路。
 */
const EDGE_EXTENSION = resolve('apps/extension/.output/edge-mv3');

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
    values: Array<{ value: string; display: string }>;
  }>;
}

test('Edge：控制台加载并完成资料初始化', async () => {
  const session = await launchExtension({ channel: 'msedge', extensionPath: EDGE_EXTENSION });
  try {
    const page = await session.context.newPage();
    await page.goto(session.url('dashboard.html'));

    await expect(page.getByRole('heading', { name: '概览', level: 1 })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('快速开始')).toBeVisible();

    const profileId = await seedProfile(page);
    expect(profileId).not.toBe('');

    const list = (await callBackground(page, 'profile.list', {})) as Envelope<Array<unknown>>;
    expect(list.ok).toBe(true);
    expect(list.data?.length).toBe(1);
  } finally {
    await session.dispose();
  }
});

test('Edge：扫描、匹配并填写原生表单', async () => {
  const server = await startFixtureServer();
  const session = await launchExtension({ channel: 'msedge', extensionPath: EDGE_EXTENSION });

  try {
    const dashboard = await session.context.newPage();
    await dashboard.goto(session.url('dashboard.html'));
    const profileId = await seedProfile(dashboard);

    const form = await session.context.newPage();
    const formUrl = `${server.url}/native-form.html`;
    await form.goto(formUrl);

    const tabId = await findTabId(dashboard, formUrl);
    const match = (await callBackground(dashboard, 'match.run', { tabId })) as Envelope<MatchData>;
    expect(match.ok).toBe(true);
    const matched = (match.data as MatchData).matches.filter(
      (item) => item.concept !== null && item.values.length > 0,
    );
    expect(matched.length).toBeGreaterThanOrEqual(4);

    const fill = (await callBackground(dashboard, 'fill.run', {
      tabId,
      profileId,
      actions: matched.map((item) => ({
        fieldId: item.fieldId,
        label: item.label,
        control: item.control,
        concept: item.concept,
        values: [item.values[0]?.value ?? ''],
        display: item.values[0]?.display ?? '',
      })),
    })) as Envelope<{ summary: { verified: number; failed: number } }>;
    expect(fill.ok).toBe(true);
    expect(fill.data?.summary.verified).toBeGreaterThanOrEqual(4);

    // 页面实际值已写入
    const name = await form.locator('#fullName').inputValue();
    expect(name).toBe('张三');

    // 历史已记录
    const history = (await callBackground(dashboard, 'history.list', {})) as Envelope<{
      stats: { sessions: number };
    }>;
    expect(history.data?.stats.sessions).toBe(1);
  } finally {
    await session.dispose();
    await server.close();
  }
});
