import { expect, test } from '@playwright/test';
import { launchExtension } from '../helpers/extension';

test('设置可保存并在刷新后保持', async () => {
  const session = await launchExtension();
  try {
    const page = await session.context.newPage();
    await page.goto(session.url('dashboard.html#/settings'));

    await expect(page.getByRole('heading', { name: '设置', level: 1 })).toBeVisible({
      timeout: 15_000,
    });

    const aiSwitch = page.getByRole('switch').first();
    await expect(aiSwitch).toHaveAttribute('aria-checked', 'false');
    await aiSwitch.click();
    await expect(aiSwitch).toHaveAttribute('aria-checked', 'true');

    await page.getByRole('button', { name: '保存设置' }).click();
    await expect(page.getByText('设置已保存')).toBeVisible({ timeout: 10_000 });

    await page.reload();
    await expect(page.getByRole('switch').first()).toHaveAttribute('aria-checked', 'true', {
      timeout: 15_000,
    });
  } finally {
    await session.dispose();
  }
});
