import { expect, test } from '@playwright/test';
import { axe } from './axe';
import { mockOnboarding, seed } from './mocks';

test('폴더 앞면 파일 수를 라이트·다크에서 확인', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  const now = new Date('2026-10-07T10:00:00+09:00');
  await page.clock.setFixedTime(now);
  const db = await mockOnboarding(page, { now });
  seed(db);
  const groups = [
    ['asset', 'cash', 'bank', 1],
    ['asset', 'deposit', 'saving', 2],
    ['asset', 'invest', 'stock_kr', 12],
    ['asset', 'pension', 'irp', 1],
    ['debt', 'credit', 'credit_loan', 2],
  ] as const;
  for (const [side, grp, kind, count] of groups) {
    for (let i = 0; i < count; i++) {
      db.assets.push({
        id: `${grp}-${i}`, side, grp, kind, name: `${grp} ${i}`, amount: 0,
        owner: 'person', owner_user_id: db.me.id, created_by: db.me.id,
        visibility: 'all', status: 'held', deleted_at: null,
        updated_at: now.toISOString(), created_at: now.toISOString(),
      });
    }
  }
  await page.goto('/assets');
  const invest = page.getByRole('button', { name: '투자 폴더 열기, 파일 12개' });
  await expect(invest.locator('.hg-folder__n')).toHaveText('12');
  await expect(page.getByRole('button', { name: /신용.*파일 2개/ })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  const before = await page.addStyleTag({ content: '.hg-folder__art > .hg-folder__n { inset-inline: auto; left: 50%; top: 64%; display: grid; place-items: center; width: 22px; height: 22px; transform: translate(-50%, -50%); border-radius: 50%; background: var(--surface); font: var(--text-caption); color: var(--ink); }' });
  await page.screenshot({ path: '/tmp/sweetwo-folder-count-before.png', animations: 'disabled' });
  await before.evaluate((element) => element.remove());
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const count = invest.locator('.hg-folder__n');
    await expect(count).toHaveCSS('color', 'rgb(59, 48, 35)');
    await expect(count).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    expect((await axe(page)).violations).toEqual([]);
    await page.screenshot({ path: `/tmp/sweetwo-folder-count-${theme}.png`, animations: 'disabled' });
  }
  await invest.click();
  await expect(page).toHaveURL(/\/assets\/items\?grp=invest/);
});
