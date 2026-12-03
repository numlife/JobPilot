import { expect, test } from '@playwright/test';
import { launchExtension } from '../helpers/extension';

test('控制台可加载并显示概览', async () => {
  const session = await launchExtension();
  try {
    const page = await session.context.newPage();
    await page.goto(session.url('dashboard.html'));

    await expect(page.getByRole('heading', { name: '概览', level: 1 })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('最近填写')).toBeVisible();
    await expect(page.getByText('已学习字段')).toBeVisible();
    await expect(page.getByText('快速开始')).toBeVisible();
  } finally {
    await session.dispose();
  }
});
