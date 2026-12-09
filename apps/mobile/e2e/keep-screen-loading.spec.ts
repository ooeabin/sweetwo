import { test, expect, type Page } from '@playwright/test';
import { type MemDb, mockOnboarding } from './mocks';

// 화면을 지우지 않는 로딩(2026-12-08 사용자 결정, 13 공통 상태 5번):
// 다음 화면 데이터를 미리 받는 동안 보던 화면을 그대로 두고 맨 위 얇은 막대만 보여 준다.
// 0.7초를 넘으면 멈추고 평소대로 뼈대를 보여 준다(느린 망에서 멈춘 것처럼 보이지 않게).
const NOW = new Date('2026-10-07T10:00:00+09:00');
const SB = 'http://127.0.0.1:54399';

function seed(db: MemDb) {
  Object.assign(db.me, {
    nickname: '찬우',
    side: 'groom',
    employment: 'regular',
    monthly_income: 3_500_000,
    payday: 25,
    payday_last: false,
    onboarding_step: 'O-67',
    onboarding_done_at: '2026-09-20T01:00:00Z',
    space_id: 'space-1',
  });
  db.space = {
    id: 'space-1',
    created_by: db.me.id,
    couple_state: 'connected',
    partner_nickname: '예빈',
    marriage_status: 'married',
    base_day: 25,
  } as MemDb['space'];
}

/**
 * 지금부터 **그 화면이 더 받아야 하는 것만** 늦춘다(홈을 다 받은 뒤에 건다).
 * 모든 요청을 늦추면 홈이 뒤늦게 다시 받는 것까지 줄을 서서, 느린 기계에서는 0.7초 한계를 넘어 버린다.
 */
const slowServer = (page: Page, ms: number, only = /checklist|pay_check/) =>
  page.route(`${SB}/**`, async (route) => {
    if (only.test(route.request().url())) await new Promise((done) => setTimeout(done, ms));
    await route.fallback();
  });

/**
 * 화면이 바뀌는 동안 무엇이 보였는지 지켜본다(끝난 뒤에 보면 이미 지나갔다):
 * 맨 위 막대, 뼈대, 그리고 막대가 떴을 때 **보던 화면(홈)이 그대로 있었는지**.
 */
type Seen = { bar: boolean; skel: boolean; keptScreen: boolean | null };
async function watchLoading(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __seen: Seen; __obs?: MutationObserver };
    w.__seen = { bar: false, skel: false, keptScreen: null };
    const note = () => {
      // 간 화면의 뼈대만 본다(홈이 뒤에서 다시 받으며 그리는 뼈대는 ‘보던 화면’ 쪽이라 제외)
      if (location.pathname !== '/' && document.querySelector('.hg-skel')) w.__seen.skel = true;
      if (document.querySelector('.hg-toploading')) {
        w.__seen.bar = true;
        if (w.__seen.keptScreen === null)
          w.__seen.keptScreen = document.querySelector('.hg-mhead__logo') !== null;
      }
    };
    w.__obs?.disconnect();
    w.__obs = new MutationObserver(note);
    w.__obs.observe(document.body, { subtree: true, childList: true, attributes: true });
    note();
  });
}
const seen = (page: Page) => page.evaluate(() => (window as unknown as { __seen: Seen }).__seen);

const openDrawerTo = async (page: Page, name: string) => {
  await page.getByRole('button', { name: '메뉴', exact: true }).click();
  await page.locator('.hg-drawer').getByRole('button', { name, exact: true }).click();
};

/** 홈이 쓰는 것을 다 받아 둔 상태(여기서부터가 평소 쓰는 모습) */
async function homeReady(page: Page) {
  await expect(page.locator('.hg-mhead__logo')).toBeVisible();
  await expect(page.locator('.hg-skel')).toHaveCount(0);
}

test('보던 화면을 지우지 않고 맨 위 막대만, 데이터가 오면 뼈대 없이 바로 내용', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/');
  await homeReady(page);

  // 홈이 받아 두지 않는 화면(W-21 지난 달 모아보기)으로, 0.7초 안에 오는 느린 응답.
  // W-21은 확인 목록 → 지난 사이클을 **이어서** 받으므로 두 번 걸린다(150×2 = 0.3초 < 0.7초 한계).
  // CI처럼 느린 기계에서도 한계를 넘지 않게 넉넉히 잡는다
  await slowServer(page, 300);
  await watchLoading(page);
  await openDrawerTo(page, '지난 달 모아보기');
  await expect(page).toHaveURL(/\/salary\/archive$/);
  await expect(
    page.getByRole('heading', { level: 1, name: '지난 달 모아보기' }),
  ).toBeVisible({ timeout: 10_000 });

  const s = await seen(page);
  expect(s.bar).toBe(true); // 맨 위 막대는 떴고
  expect(s.keptScreen).toBe(true); // 그때 보던 화면(홈)이 그대로 있었고
  expect(s.skel).toBe(false); // 뼈대는 한 번도 안 보였다
  await expect(page.locator('.hg-toploading')).toHaveCount(0);
});

test('너무 오래 걸리면(0.7초 넘음) 멈추고 평소대로 뼈대', async ({ page }, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/');
  await homeReady(page);

  await slowServer(page, 2_000);
  await openDrawerTo(page, '지난 달 모아보기');

  // 0.7초에서 멈추고 화면으로 넘어가 뼈대를 보여 준다(멈춘 것처럼 보이지 않게)
  await expect(page).toHaveURL(/\/salary\/archive$/, { timeout: 1_500 });
  await expect(page.locator('.hg-skel').first()).toBeVisible();
});
