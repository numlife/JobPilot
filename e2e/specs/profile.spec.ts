import { expect, test } from '@playwright/test';
import { launchExtension } from '../helpers/extension';

test('首次创建资料库、保存资料、锁定与解锁', async () => {
  const session = await launchExtension();
  try {
    const page = await session.context.newPage();
    await page.goto(session.url('dashboard.html#/profile'));

    await expect(page.getByRole('heading', { name: '创建资料库' })).toBeVisible({
      timeout: 15_000,
    });
    await page.getByLabel('解锁口令').fill('test-passphrase');
    await page.getByLabel('确认口令').fill('test-passphrase');
    await page.getByRole('button', { name: '创建并解锁' }).click();

    await expect(page.getByRole('heading', { name: '创建第一份资料' })).toBeVisible();
    await page.getByLabel('版本名称').fill('后端-2027');
    await page.getByLabel('目标岗位').fill('后端开发');
    await page.getByRole('button', { name: '创建版本' }).click();

    const basicsCard = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: '基本信息' }) });
    await expect(basicsCard).toBeVisible({ timeout: 15_000 });

    await page.getByLabel('姓名').fill('张三');
    await page.getByLabel('手机号').fill('13800138000');
    await page.getByLabel('邮箱').fill('zhangsan@example.com');
    await basicsCard.getByRole('button', { name: '保存本区' }).click();
    await expect(basicsCard.getByText('已保存')).toBeVisible();

    await page.reload();
    await expect(basicsCard).toBeVisible({ timeout: 15_000 });
    await expect(page.getByLabel('姓名')).toHaveValue('张三');
    await expect(page.getByLabel('手机号')).toHaveValue('13800138000');

    await page.getByRole('button', { name: '锁定' }).click();
    await expect(page.getByRole('heading', { name: '解锁资料库' })).toBeVisible();

    await page.getByLabel('解锁口令').fill('wrong-passphrase');
    await page.getByRole('button', { name: '解锁' }).click();
    await expect(page.getByText('口令不正确')).toBeVisible();

    await page.getByLabel('解锁口令').fill('test-passphrase');
    await page.getByRole('button', { name: '解锁' }).click();
    await expect(page.getByLabel('姓名')).toHaveValue('张三', { timeout: 15_000 });
  } finally {
    await session.dispose();
  }
});
