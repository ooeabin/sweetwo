import { test } from '@playwright/test';
import { mockOnboarding, seed } from './mocks';
test.use({ channel: 'chrome' });
test('cal head heights', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.clock.setFixedTime(new Date('2026-10-07T10:00:00+09:00'));
  const db = await mockOnboarding(page, { now: new Date('2026-10-07T10:00:00+09:00') });
  seed(db);
  await page.goto('/calendar');
  const h = page.locator('.hg-cal__head');
  await h.waitFor();
  const m = async () => await h.evaluate((e) => {
    const r = e.getBoundingClientRect();
    const mb = e.querySelector('.hg-cal__month')?.getBoundingClientRect();
    const tb = e.querySelector('.hg-cal__today')?.getBoundingClientRect();
    return { head: r.height, month: mb?.height, today: tb?.height ?? null };
  });
  console.log('10월(오늘 없음):', JSON.stringify(await m()));
  await page.getByRole('button', { name: /달 고르기/ }).click().catch(() => {});
  console.log('열린 뒤:', JSON.stringify(await m()));
});
