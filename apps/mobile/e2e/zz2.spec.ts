import { test } from '@playwright/test';
import { mockOnboarding, seed } from './mocks';
const NOW = new Date('2026-10-07T10:00:00+09:00');
test('f03', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets/new?side=asset');
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${process.env.HOME}/Desktop/f03-1.png`, fullPage: true });
  await page.getByRole('button', { name: '예금·적금' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${process.env.HOME}/Desktop/f03-2.png`, fullPage: true });
});
