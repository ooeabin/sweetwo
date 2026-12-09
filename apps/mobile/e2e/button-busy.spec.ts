import { test, expect, type Route } from '@playwright/test';
import { mockOnboarding, seed } from './mocks';

// 동작 버튼은 누르는 동안 버튼 안 로딩 + 두 번 누르기 막음(13 공통 상태 5번, 2026-11-06 규칙.
// 2026-12-09 사용자 요청으로 빠져 있던 버튼들에 마저 적용).
const NOW = new Date('2026-10-07T10:00:00+09:00');
const SB = 'http://127.0.0.1:54399';

/** 저장(공간 고치기)만 늦춘다 */
const slowSave = (ms: number) => async (route: Route) => {
  if (route.request().method() !== 'GET' && /couple_space/.test(route.request().url()))
    await new Promise((done) => setTimeout(done, ms));
  await route.fallback();
};

test('저장하는 동안 그 버튼은 ‘처리 중’이고 다시 눌러도 한 번만 저장한다', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.space ?? {}, {
    couple_state: 'connected',
    partner_nickname: '예빈',
    marriage_status: 'engaged',
    wedding_date: null,
  });
  let saves = 0;
  await page.route(`${SB}/**`, async (route) => {
    if (route.request().method() === 'PATCH' && /couple_space/.test(route.request().url())) saves++;
    await slowSave(600)(route);
  });
  await page.goto('/settings/me/wedding');
  const later = page.getByRole('button', { name: '아직 안 정했어요' });
  await expect(later).toBeVisible();

  await later.click();
  await expect(later).toHaveAttribute('aria-busy', 'true'); // 처리 중 표시
  await later.click({ force: true }); // 두 번 눌러도
  await later.click({ force: true });
  await expect(page.getByRole('heading', { level: 1, name: '내 정보' })).toBeVisible();
  expect(saves).toBe(1); // 저장은 한 번만
  await expect(later).toHaveCount(0); // 저장이 끝나 화면을 떠났다
});
