import { expect, test, type Page } from '@playwright/test';
import { launchExtension } from '../helpers/extension';
import { startFixtureServer } from '../helpers/server';

interface ScanEnvelope {
  ok?: boolean;
  data?: {
    summary?: {
      fillable: number;
      skippedDangerous: number;
      skippedHidden: number;
    };
  };
  error?: { message?: string };
}

async function requestScan(dashboard: Page, pageUrl: string): Promise<ScanEnvelope> {
  const response = await dashboard.evaluate(async (targetUrl) => {
    const api = (
      globalThis as unknown as {
        chrome: {
          tabs: {
            query: (
              query: Record<string, unknown>,
            ) => Promise<Array<{ id?: number; url?: string }>>;
          };
          runtime: { sendMessage: (message: unknown) => Promise<unknown> };
        };
      }
    ).chrome;

    const tabs = await api.tabs.query({ url: 'http://127.0.0.1/*' });
    const target = tabs.find((tab) => tab.url === targetUrl);
    if (target?.id === undefined) {
      return { ok: false, error: { message: 'fixture tab not found' } };
    }

    return api.runtime.sendMessage({
      protocolVersion: 1,
      id: crypto.randomUUID(),
      type: 'scan.start',
      sentAt: Date.now(),
      payload: { tabId: target.id },
    });
  }, pageUrl);

  return response as ScanEnvelope;
}

test('扫描网申表单并在控制台展示识别结果', async () => {
  const server = await startFixtureServer();
  const session = await launchExtension();

  try {
    const formPage = await session.context.newPage();
    const formUrl = `${server.url}/native-form.html`;
    await formPage.goto(formUrl);
    await formPage.waitForLoadState('domcontentloaded');

    const dashboard = await session.context.newPage();
    await dashboard.goto(session.url('dashboard.html#/scan'));

    const envelope = await requestScan(dashboard, formUrl);
    expect(envelope.ok, envelope.error?.message ?? 'scan failed').toBe(true);
    expect(envelope.data?.summary?.fillable).toBe(11);
    expect(envelope.data?.summary?.skippedDangerous).toBeGreaterThanOrEqual(3);
    expect(envelope.data?.summary?.skippedHidden).toBeGreaterThanOrEqual(1);

    await dashboard.reload();
    await expect(dashboard.getByRole('heading', { name: '字段识别结果' })).toBeVisible({
      timeout: 15_000,
    });

    for (const label of [
      '姓名',
      '手机号',
      '最高学历',
      '性别',
      '到岗时间',
      '自我评价',
      '项目亮点',
      '期望城市',
      '影子字段',
    ]) {
      await expect(dashboard.getByText(label, { exact: true }).first()).toBeVisible();
    }

    await expect(dashboard.getByText('登录密码', { exact: true })).toHaveCount(0);
    await expect(dashboard.getByText('图形验证码', { exact: true })).toHaveCount(0);
    await expect(dashboard.getByText('隐藏字段', { exact: true })).toHaveCount(0);
    await expect(dashboard.getByText('禁用字段', { exact: true })).toHaveCount(0);
  } finally {
    await session.dispose();
    await server.close();
  }
});

test('等待动态插入的字段后再返回结果', async () => {
  const server = await startFixtureServer();
  const session = await launchExtension();

  try {
    const formPage = await session.context.newPage();
    const formUrl = `${server.url}/native-form.html`;
    await formPage.goto(formUrl);
    await formPage.evaluate(() => {
      window.setTimeout(() => {
        const container = document.createElement('div');
        container.innerHTML =
          '<label for="dynamicField">动态字段</label><input id="dynamicField" name="dynamicField" />';
        document.querySelector('form')?.appendChild(container);
      }, 250);
    });

    const dashboard = await session.context.newPage();
    await dashboard.goto(session.url('dashboard.html#/scan'));
    const envelope = await requestScan(dashboard, formUrl);

    expect(envelope.ok, envelope.error?.message ?? 'scan failed').toBe(true);

    await dashboard.reload();
    await expect(dashboard.getByText('动态字段', { exact: true }).first()).toBeVisible({
      timeout: 15_000,
    });
  } finally {
    await session.dispose();
    await server.close();
  }
});

test('300 字段页面扫描在 800ms 内完成', async () => {
  const server = await startFixtureServer();
  const session = await launchExtension();

  try {
    const formPage = await session.context.newPage();
    const formUrl = `${server.url}/native-form.html`;
    await formPage.goto(formUrl);
    await formPage.evaluate(() => {
      const form = document.querySelector('form');
      for (let index = 0; index < 300; index += 1) {
        const container = document.createElement('div');
        container.innerHTML = `<label for="bulk${index}">批量字段${index}</label><input id="bulk${index}" name="bulk${index}" />`;
        form?.appendChild(container);
      }
    });

    const dashboard = await session.context.newPage();
    await dashboard.goto(session.url('dashboard.html#/scan'));
    const envelope = await requestScan(dashboard, formUrl);

    expect(envelope.ok, envelope.error?.message ?? 'scan failed').toBe(true);
    expect(envelope.data?.summary?.fillable).toBeGreaterThanOrEqual(300);
    expect(envelope.data?.summary?.durationMs).toBeLessThanOrEqual(800);
  } finally {
    await session.dispose();
    await server.close();
  }
});
