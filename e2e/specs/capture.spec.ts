import { expect, test } from '@playwright/test';
import { callBackground, findTabId, TEST_PASSPHRASE } from '../helpers/extension-api';
import { launchExtension } from '../helpers/extension';
import { startFixtureServer } from '../helpers/server';

test('采集已填简历、修改保存、重开读取、选择多段经历后跨网页填写', async () => {
  const server = await startFixtureServer();
  const session = await launchExtension();
  try {
    const dashboard = await session.context.newPage();
    await dashboard.goto(session.url('dashboard.html'));
    expect(
      (await callBackground(dashboard, 'security.initialize', { passphrase: TEST_PASSPHRASE })).ok,
    ).toBe(true);
    const source = await session.context.newPage();
    await source.goto(`${server.url}/capture-source.html`);
    const tabId = await findTabId(dashboard, source.url());
    await dashboard.goto(session.url(`dashboard.html#/capture?tabId=${tabId}`));
    await dashboard.getByRole('button', { name: '扫描已填写内容', exact: true }).click();
    await expect(dashboard.getByLabel('已填写内容')).toHaveCount(8);
    await expect(dashboard.getByLabel('已填写内容').nth(0)).toHaveValue('示例用户');
    await dashboard.getByLabel('已填写内容').nth(2).fill('edited@example.com');
    await dashboard.getByRole('button', { name: '继续采集当前步骤' }).click();
    // 只新增修改前的邮箱候选，其他相同字段不会重复。
    await expect(dashboard.getByLabel('已填写内容')).toHaveCount(9);
    await dashboard.getByRole('checkbox').last().uncheck();
    await dashboard.getByRole('button', { name: '确认并保存为新版本' }).click();
    await expect(dashboard.getByText('保存成功。', { exact: false })).toBeVisible();
    const profiles = await callBackground(dashboard, 'profile.list');
    const profileList = profiles.data as Array<{ id: string }>;
    expect(profileList).toHaveLength(1);
    const profileId = profileList[0]?.id;
    expect(profileId).toBeDefined();
    const bundle = await callBackground(dashboard, 'profile.get', { id: profileId });
    expect(JSON.stringify(bundle.data)).not.toContain('do-not-capture');
    expect(JSON.stringify(bundle.data)).toContain('edited@example.com');
    const cached = await dashboard.evaluate(async () => {
      const api = (
        globalThis as unknown as {
          chrome: { storage: { session: { get: (key: null) => Promise<unknown> } } };
        }
      ).chrome;
      return JSON.stringify(await api.storage.session.get(null));
    });
    expect(cached).not.toContain('edited@example.com');
    expect(cached).not.toContain('示例大学甲');

    await dashboard.goto(session.url(`dashboard.html#/capture?profileId=${profileId}`));
    await expect(dashboard.getByLabel('已填写内容')).toHaveCount(8);
    await expect(dashboard.getByLabel('已填写内容').nth(2)).toHaveValue('edited@example.com');

    const target = await session.context.newPage();
    await target.goto(`${server.url}/capture-target.html`);
    const targetId = await findTabId(dashboard, target.url());
    const match = await callBackground(dashboard, 'match.run', { tabId: targetId });
    expect(match.ok, match.error?.message).toBe(true);
    await dashboard.goto(session.url('dashboard.html#/fill'));
    const picker = dashboard.getByLabel('选择 毕业院校 的资料来源');
    await expect(picker).toBeVisible();
    const third = picker.locator('option').filter({ hasText: '示例大学丙' });
    await picker.selectOption((await third.getAttribute('value')) ?? '');
    await dashboard.getByRole('button', { name: /填写选中项/ }).click();
    await expect(target.locator('#targetName')).toHaveValue('示例用户');
    await expect(target.locator('#targetPhone')).toHaveValue('13800000000');
    await expect(target.locator('#targetEmail')).toHaveValue('edited@example.com');
    await expect(target.locator('#targetDegree')).toHaveValue('b-master');
    await expect(target.locator('input[value="b-f"]')).toBeChecked();
    await expect(target.locator('#targetSchool')).toHaveValue('示例大学丙');
    await expect(target.locator('#targetPassword')).toHaveValue('');
    await expect(target.locator('#targetCode')).toHaveValue('');
    expect(await source.evaluate('window.captureSubmits')).toBe(0);
    expect(await target.evaluate('window.captureSubmits')).toBe(0);

    await callBackground(dashboard, 'security.lock');
    expect((await callBackground(dashboard, 'capture.scan', { tabId })).ok).toBe(false);
  } finally {
    await session.dispose();
    await server.close();
  }
});
