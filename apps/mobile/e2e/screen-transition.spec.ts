import { test, expect, type Page } from '@playwright/test';
import { type MemDb, mockOnboarding } from './mocks';
import { settled } from './motion';

// 화면 전환(2026-12-08 사용자 결정 ‘‹ 화면만, CSS로만’, DESIGN ‘움직임’):
// ‹가 있는 화면(홈 밖 모든 화면)만 들어올 때 옆에서 밀려 들어온다(들어감 fwd, ‹로 나감 back).
// 홈과 처음 띄운 화면은 움직이지 않고, ‘동작 줄이기’면 전환이 없다.
// 움직이는 것은 앱 틀이 아니라 그 바깥 화면 칸(hg-screen)이라 뼈대 → 내용으로 바뀌어도 한 번 쭉 들어온다.
const NOW = new Date('2026-10-07T10:00:00+09:00');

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
    // 2026-12-07 ADR 0013: 앱은 둘이어야 시작한다
    couple_state: 'connected',
    partner_nickname: '예빈',
    marriage_status: 'married',
    base_day: 25,
  } as MemDb['space'];
  // 2026-12-07 ADR 0013: 템플릿은 저절로 생기지 않는다. /salary/plan/current가 갈 곳이 있게 한 벌 심는다
  db.splits.push({
    id: 'split-1',
    owner_user_id: null,
    name: '기본 템플릿',
    is_active: true,
    split_line: [
      {
        id: 'split-1-line-0',
        split_id: 'split-1',
        kind: 'custom',
        goal_id: null,
        user_id: null,
        name: '공과금',
        amount: 880_000,
        sort: 0,
        in_checklist: true,
        auto_pay: false,
        auto_day: null,
      },
    ],
  } as unknown as MemDb['splits'][number]);
}

/** 지금 화면 칸에 붙은 방향(없으면 ''). 이름이 두 벌이라(-b) 뒤는 떼고 본다 */
const dir = (page: Page) =>
  page.evaluate(() => {
    const e = document.querySelector('.hg-screen');
    const c = [...(e?.classList ?? [])].find((x) => x.startsWith('hg-screen--'));
    return c ? c.replace('hg-screen--', '').replace(/-b$/, '') : '';
  });

/** 들어오는 동안 실제로 옆에서 밀려 왔는지(translateX 표본). 끝나면 0 */
const slide = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number[]>((done) => {
        const out: number[] = [];
        const t0 = performance.now();
        const tick = () => {
          const e = document.querySelector('.hg-screen');
          if (e) out.push(new DOMMatrixReadOnly(getComputedStyle(e).transform).m41);
          if (performance.now() - t0 < 500) requestAnimationFrame(tick);
          else done(out);
        };
        requestAnimationFrame(tick);
      }),
  );

test('‹ 화면은 밀려 들어오고 ‹로 나가면 반대 방향, 홈은 움직이지 않음', async ({ page }, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);

  // 처음 띄운 홈: 전환 없음
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^알림/ })).toBeVisible();
  expect(await dir(page)).toBe('');

  // 홈 → 알림(‹ 있는 화면): 오른쪽에서 밀려 들어온다. 뼈대 → 내용으로 바뀌는 동안에도 끊기지 않음
  const moving = slide(page);
  await page.locator('.hg-frame__mhead').getByRole('button', { name: /^알림/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: '알림' })).toBeVisible();
  expect(await dir(page)).toBe('fwd');
  const xs = await moving;
  expect(Math.max(...xs)).toBeGreaterThan(8); // 오른쪽에서(+)
  expect(xs.filter((x) => x > 0.5).length).toBeGreaterThan(3); // 한 프레임이 아니라 이어서 움직임
  await settled(page);
  expect(await page.locator('.hg-screen').evaluate((e) => getComputedStyle(e).transform)).toBe(
    'none',
  ); // 끝나면 제자리

  // 알림 → 알림 설정: 같은 방향으로 또 들어가도 다시 움직인다(이름 두 벌)
  const again = slide(page);
  await page.getByRole('button', { name: '알림 종류 고르기' }).click();
  await expect(page).toHaveURL(/\/settings\/notifications$/);
  expect(await dir(page)).toBe('fwd');
  expect(Math.max(...(await again))).toBeGreaterThan(8);

  // ‹로 나감: 왼쪽에서(−)
  const back = slide(page);
  await page.getByRole('button', { name: '뒤로' }).first().click();
  await expect(page).toHaveURL(/\/notifications$/);
  expect(await dir(page)).toBe('back');
  expect(Math.min(...(await back))).toBeLessThan(-8);

  // 하위 화면 → 홈: 홈은 바탕이라 움직이지 않음
  await page.getByRole('button', { name: '뒤로' }).first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('.hg-mhead__logo')).toBeVisible();
  expect(await dir(page)).toBe('');

  // 탭 첫 화면(월급)도 ‹가 있어 같이 움직인다(서랍 → 월급)
  await page.getByRole('button', { name: '메뉴', exact: true }).click();
  await page.locator('.hg-drawer').getByRole('button', { name: '월 수입', exact: true }).click();
  await expect(page).toHaveURL(/\/salary$/);
  expect(await dir(page)).toBe('fwd');
});

test('주소만 바꿔치는 이동(문이 보내는 곳, 옛 주소 넘김)은 움직이지 않음', async ({ page }, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // /salary/plan/current → 이번 달 쓰는 템플릿으로 바꿔치기(REPLACE): 사람이 넘긴 화면이 아니다.
  // 방향 클래스는 들어온 뒤에도 남아 있어, 없으면 전환이 아예 없었다는 뜻
  await page.goto('/salary/plan/current');
  await expect(page).toHaveURL(/\/salary\/plan\/[^/]+$/);
  await expect(page.getByRole('heading', { level: 1, name: '기본 템플릿' })).toBeVisible();
  expect(await dir(page)).toBe('');
});

test('깊은 링크로 바로 연 ‹ 화면은 전환 없음, ‘동작 줄이기’면 움직임 없음', async ({ page }, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);

  // 주소로 바로 연 하위 화면: 라우터가 POP으로 알려 주지만 ‘뒤로 나가는’ 모양으로 들어오지 않는다
  await page.goto('/notifications');
  await expect(page.getByRole('heading', { level: 1, name: '알림' })).toBeVisible();
  expect(await dir(page)).toBe('');

  // ‘동작 줄이기’: 방향은 붙어도 움직이지는 않음
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const still = slide(page);
  await page.getByRole('button', { name: '알림 종류 고르기' }).click();
  await expect(page).toHaveURL(/\/settings\/notifications$/);
  expect(await dir(page)).toBe('fwd');
  expect((await still).every((x) => x === 0)).toBe(true);
});

// 2026-12-15 사용자 제보 “‹ 눌렀을 때 애니메이션이 모든 화면에서 동일하지 않은 것 같아”:
// 되돌아갈 기록이 없어 ‹가 주소로 보내는 화면(useBackOr fallback)도 ‘뒤로’ 움직임이어야 한다
test('‹는 기록이 없어 주소로 보낼 때도 ‘뒤로’ 움직임', async ({ page }, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 깊은 링크로 바로 열면 돌아갈 기록이 없어 ‹가 위 화면 주소로 보낸다(nav(fallback))
  await page.goto('/settings/notifications');
  await expect(page.getByRole('heading', { level: 1, name: '알림' })).toBeVisible();
  await page.getByRole('button', { name: '뒤로' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  expect(await dir(page)).toBe('back');
});
