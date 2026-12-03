import { expect, test } from '@playwright/test';
import { launchExtension } from '../helpers/extension';

test('Popup 可打开控制台', async () => {
  const session = await launchExtension();
  try {
    const popup = await session.context.newPage();
    await popup.setViewportSize({ width: 380, height: 600 });
    await popup.goto(session.url('popup.html'));

    const openButton = popup.getByRole('button', { name: '打开控制台' });
    await expect(openButton).toBeVisible({ timeout: 15_000 });

    const pagePromise = session.context.waitForEvent('page');
    await openButton.click();
    const dashboard = await pagePromise;

    await expect(dashboard.getByRole('heading', { name: '概览', level: 1 })).toBeVisible({
      timeout: 15_000,
    });
  } finally {
    await session.dispose();
  }
});
