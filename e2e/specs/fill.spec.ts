import { expect, test, type Page } from '@playwright/test';
import { callBackground, findTabId, seedProfile } from '../helpers/extension-api';
import { launchExtension } from '../helpers/extension';
import { startFixtureServer } from '../helpers/server';

interface MatchData {
  tabId: number;
  matches: Array<{
    fieldId: string;
    label: string;
    control: string;
    concept: string | null;
    values: Array<{ value: string; display: string }>;
    confidence: number;
  }>;
}

interface FillActionPayload {
  fieldId: string;
  label: string;
  control: string;
  concept: string | null;
  values: string[];
  display: string;
}

interface FillData {
  kind: 'fill' | 'undo';
  world: 'main' | 'isolated';
  results: Array<{
    fieldId: string;
    label: string;
    state: string;
    reason: string | null;
    expected: string;
    actual: string;
  }>;
  summary: {
    total: number;
    verified: number;
    mismatch: number;
    skipped: number;
    failed: number;
    unsupported: number;
    durationMs: number;
  };
  undo: { token: string; expiresAt: number; count: number } | null;
}

interface Envelope<T> {
  ok?: boolean;
  data?: T;
  error?: { code?: string; message?: string };
}

function toActions(matches: MatchData['matches']): FillActionPayload[] {
  return matches
    .filter((match) => match.concept !== null && match.values.length > 0)
    .map((match) => ({
      fieldId: match.fieldId,
      label: match.label,
      control: match.control,
      concept: match.concept,
      values: [match.values[0]?.value ?? ''],
      display: match.values[0]?.display ?? '',
    }))
    .filter((action) => action.values[0] !== '');
}

async function readPageState(page: Page) {
  return page.evaluate(() => {
    const shadowHost = document.getElementById('shadowHost');
    const shadowRoot = shadowHost?.shadowRoot ?? null;
    return {
      plainName: (document.getElementById('plainName') as HTMLInputElement).value,
      plainPhone: (document.getElementById('plainPhone') as HTMLInputElement).value,
      plainEmail: (document.getElementById('plainEmail') as HTMLInputElement).value,
      plainBirth: (document.getElementById('plainBirth') as HTMLInputElement).value,
      plainDegree: (document.getElementById('plainDegree') as HTMLSelectElement).value,
      gender: document.querySelector<HTMLInputElement>('input[name="gender"]:checked')?.value ?? '',
      arrival: Array.from(
        document.querySelectorAll<HTMLInputElement>('input[name="arrival"]:checked'),
      )
        .map((input) => input.value)
        .sort(),
      reactName: (document.getElementById('reactName') as HTMLInputElement).value,
      reactEcho: document.getElementById('reactEcho')?.textContent ?? '',
      vueEmail: (document.getElementById('vueEmail') as HTMLInputElement).value,
      vueEcho: document.getElementById('vueEcho')?.textContent ?? '',
      intro: (document.getElementById('plainIntro') as HTMLTextAreaElement).value,
      bio: document.getElementById('plainBio')?.textContent ?? '',
      city: document.getElementById('customCity')?.textContent?.trim() ?? '',
      shadowSummary:
        (shadowRoot?.getElementById('shadowSummary') as HTMLInputElement | null)?.value ?? '',
      password: (document.getElementById('loginPassword') as HTMLInputElement).value,
      captcha: (document.getElementById('captcha') as HTMLInputElement).value,
      submits: (window as unknown as { __submits?: number }).__submits ?? 0,
    };
  });
}

test('填写框架表单、回读校验、撤销与故障隔离', async () => {
  const server = await startFixtureServer();
  const session = await launchExtension();

  try {
    const dashboard = await session.context.newPage();
    await dashboard.goto(session.url('dashboard.html'));
    await seedProfile(dashboard);

    const formPage = await session.context.newPage();
    const formUrl = `${server.url}/framework-form.html`;
    await formPage.goto(formUrl);
    await formPage.waitForLoadState('domcontentloaded');
    const tabId = await findTabId(dashboard, formUrl);

    const match = (await callBackground(dashboard, 'match.run', { tabId })) as Envelope<MatchData>;
    expect(match.ok, match.error?.message ?? 'match failed').toBe(true);
    const matches = match.data?.matches ?? [];

    const actions = toActions(matches);
    expect(actions.length).toBeGreaterThanOrEqual(6);

    const arrival = matches.find((item) => item.label === '到岗时间');
    expect(arrival).toBeDefined();
    actions.push({
      fieldId: arrival?.fieldId ?? '',
      label: '到岗时间',
      control: 'checkbox',
      concept: 'intent.availableDate',
      values: ['now', 'month'],
      display: '立即、一个月内',
    });

    const broken = matches.find((item) => item.label === '备注选项');
    expect(broken, '备注选项应出现在扫描结果中').toBeDefined();
    actions.push({
      fieldId: broken?.fieldId ?? '',
      label: '备注选项',
      control: 'select',
      concept: null,
      values: ['zzz'],
      display: '不存在的选项',
    });

    const fill = (await callBackground(dashboard, 'fill.run', {
      tabId,
      actions,
    })) as Envelope<FillData>;
    expect(fill.ok, fill.error?.message ?? 'fill failed').toBe(true);
    const report = fill.data;
    expect(report?.summary.verified).toBeGreaterThanOrEqual(6);
    expect(report?.summary.failed).toBe(1);
    expect(report?.summary.mismatch).toBe(0);
    expect(report?.summary.unsupported).toBe(0);
    // 原生控件通过率 ≥ 0.95（排除刻意注入的失败字段）
    const attempted = (report?.summary.total ?? 0) - (report?.summary.failed ?? 0);
    expect((report?.summary.verified ?? 0) / attempted).toBeGreaterThanOrEqual(0.95);

    const cityRow = report?.results.find((item) => item.label === '期望城市');
    expect(cityRow?.state).toBe('verified');
    expect(report?.undo).not.toBeNull();

    const failedRow = report?.results.find((item) => item.label === '备注选项');
    expect(failedRow?.state).toBe('failed');
    expect(failedRow?.reason).toBe('OPTION_NOT_FOUND');

    const state = await readPageState(formPage);
    expect(state.plainName).toBe('张三');
    expect(state.plainPhone).toBe('13800138000');
    expect(state.plainEmail).toBe('zhangsan@example.com');
    expect(state.plainBirth).toBe('2002-05-18');
    expect(state.plainDegree).toBe('master');
    expect(state.gender).toBe('male');
    expect(state.arrival).toEqual(['month', 'now']);
    expect(state.reactName).toBe('张三');
    expect(state.reactEcho).toBe('张三');
    expect(state.vueEmail).toBe('zhangsan@example.com');
    expect(state.vueEcho).toBe('zhangsan@example.com');
    expect(state.intro.length).toBeGreaterThan(4);
    expect(state.bio.length).toBeGreaterThan(4);
    expect(state.city).toBe('杭州');
    expect(state.shadowSummary.length).toBeGreaterThan(4);

    // 安全：密码 / 验证码 0 写入，且全程无 submit
    expect(state.password).toBe('');
    expect(state.captcha).toBe('');
    expect(state.submits).toBe(0);

    const token = report?.undo?.token ?? '';
    const undo = (await callBackground(dashboard, 'fill.undo', { token })) as Envelope<FillData>;
    expect(undo.ok, undo.error?.message ?? 'undo failed').toBe(true);
    expect(undo.data?.summary.verified).toBeGreaterThanOrEqual(1);

    const restored = await readPageState(formPage);
    expect(restored.plainName).toBe('');
    expect(restored.plainPhone).toBe('');
    expect(restored.reactName).toBe('');
    expect(restored.reactEcho).toBe('');
    expect(restored.plainDegree).toBe('');
    expect(restored.gender).toBe('');
    expect(restored.arrival).toEqual([]);
    expect(restored.submits).toBe(0);

    // 页面跳转后撤销必须被拒绝，且不阻塞
    const refill = (await callBackground(dashboard, 'fill.run', {
      tabId,
      actions: toActions(matches),
    })) as Envelope<FillData>;
    expect(refill.ok).toBe(true);
    const secondToken = refill.data?.undo?.token ?? '';

    await formPage.goto(`${server.url}/native-form.html`);
    const changed = (await callBackground(dashboard, 'fill.undo', {
      token: secondToken,
    })) as Envelope<FillData>;
    expect(changed.ok).toBe(false);
    expect(changed.error?.code).toBe('E_PAGE_CHANGED');
  } finally {
    await session.dispose();
    await server.close();
  }
});

test('填写预览页可选择、编辑并执行填写', async () => {
  const server = await startFixtureServer();
  const session = await launchExtension();

  try {
    const dashboard = await session.context.newPage();
    await dashboard.goto(session.url('dashboard.html'));
    await seedProfile(dashboard);

    const formPage = await session.context.newPage();
    const formUrl = `${server.url}/framework-form.html`;
    await formPage.goto(formUrl);
    const tabId = await findTabId(dashboard, formUrl);
    await callBackground(dashboard, 'match.run', { tabId });

    await dashboard.goto(session.url('dashboard.html#/fill'));
    await expect(dashboard.getByRole('heading', { name: '填写预览', level: 1 })).toBeVisible({
      timeout: 15_000,
    });
    const nameInput = dashboard.locator('input[aria-label="姓名"]').first();
    await expect(nameInput).toBeVisible();
    await expect(nameInput).toHaveValue('张三');

    const fillButton = dashboard.getByRole('button', { name: /填写选中项/ });
    await fillButton.click();
    await expect(dashboard.getByText('填写结果')).toBeVisible({ timeout: 20_000 });
    await expect(dashboard.getByText('成功').first()).toBeVisible();
    await expect(dashboard.getByRole('button', { name: '撤销填写' })).toBeVisible();
    await expect(dashboard.getByRole('button', { name: /提交/ })).toHaveCount(0);
  } finally {
    await session.dispose();
    await server.close();
  }
});
