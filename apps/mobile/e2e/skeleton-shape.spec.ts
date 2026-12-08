import { test, expect, type Page, type Route } from '@playwright/test';
import { mockOnboarding, seed as seedHome } from './mocks';

// 뼈대 모양 점검(2026-12-08, design Skeleton.md): 불러오는 중 뼈대는 **실제 화면과 같은 모양·바탕**이어야
// 내용이 들어올 때 자리와 바탕색이 튀지 않는다. 회색 바탕 화면(W-02·W-01t)은 뼈대도 회색 바탕.
const NOW = new Date('2026-10-07T10:00:00+09:00');
const SB = 'http://127.0.0.1:54399';

/** 월급 계획·확인 목록만 늦춘다(계정·공간은 그대로 받아 화면까지 들어간다) */
const slowPlan = async (route: Route) => {
  if (/pay_checklist|salary_split|checklist/.test(route.request().url()))
    await new Promise((done) => setTimeout(done, 8_000));
  await route.fallback();
};

async function open(page: Page, path: string) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seedHome(db);
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
  await page.route(`${SB}/**`, slowPlan);
  await page.goto(path);
}

test('W-02 뼈대: 회색 바탕 위 종이 한 장 + 확인 줄(실제 화면과 같은 모양)', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await open(page, '/salary');
  const paper = page.locator('.hg-skelpaper');
  await expect(paper).toBeVisible();
  // 종이 안에 확인 줄 5개 자리(실제 줄과 같은 칸·높이)
  await expect(paper.locator('.hg-skelpaper__row')).toHaveCount(5);
  // 바탕이 실제 화면과 같은 회색(흰 바탕이면 내용이 들어올 때 바탕색이 번쩍인다)
  await expect(page.locator('.hg-frame')).toHaveClass(/hg-frame--alt/);
  await expect(page.locator('.hg-mhead__title')).toHaveText('이번 달 월급 체크');
});

test('W-01t 뼈대도 회색 바탕, 그 밖 화면(알림)은 흰 바탕 그대로', async ({ page }, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await open(page, '/salary/plan');
  await expect(page.locator('.hg-mhead__title')).toHaveText('월급 템플릿');
  await expect(page.locator('.hg-skel').first()).toBeVisible();
  await expect(page.locator('.hg-frame')).toHaveClass(/hg-frame--alt/);

  await page.goto('/notifications');
  await expect(page.getByRole('heading', { level: 1, name: '알림' })).toBeVisible();
  await expect(page.locator('.hg-frame')).not.toHaveClass(/hg-frame--alt/);
});
