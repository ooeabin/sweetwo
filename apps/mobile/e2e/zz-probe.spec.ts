import { test, expect } from '@playwright/test';
import { mockOnboarding, seed } from './mocks';
const NOW = new Date('2026-10-07T10:00:00+09:00');
test('probe', async ({ page }, info) => {
  test.skip(info.project.name !== 'narrow', 'narrow');
  page.on('console', (m) => { if (m.text().includes('[probe]')) console.log(m.text()); });
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets/quick');
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.evaluate(() => {
    const push = history.pushState.bind(history);
    const rep = history.replaceState.bind(history);
    history.pushState = (...a: Parameters<typeof history.pushState>) => { console.log('[probe] push', String(a[2])); return push(...a); };
    history.replaceState = (...a: Parameters<typeof history.replaceState>) => { console.log('[probe] replace', String(a[2])); return rep(...a); };
  });
  await page.getByRole('button', { name: '뒤로' }).first().click();
  await page.waitForTimeout(800);
  console.log('[probe] url', page.url());
});
