import { test, expect, type Page } from '@playwright/test';
import { mockOnboarding, mockSupabase, seed } from './mocks';

// 공통 Toast: 화면 아래 고정 주 버튼 위로 뜸(2026-11-23, StickyBar `--hg-bottom-bar-h`). W-21 빈 상태는 가운데쯤 + slate.
const NOW = new Date('2026-10-07T10:00:00+09:00');

async function open(page: Page, path: string) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto(path);
  return db;
}

test('고정 버튼이 없는 W-02에서 토스트가 화면 아래에 뜸(확인했어요, 건너뜀)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/salary');
  await expect(page.locator('.hg-stickybar')).toHaveCount(0);

  // 2026-12-18: ‘다른 금액으로 했어요’는 같은 시트 안에서 금액(기본 0원)·사유를 받고 ‘확인’
  await page.locator('.hg-transfer__open', { hasText: '식비' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: '다른 금액으로 했어요' }).click();
  await page.getByRole('dialog').getByLabel('얼마로 했어요?').fill('700000');
  await page.getByRole('dialog').getByRole('button', { name: '확인' }).click();
  await expect(page.locator('.hg-toast')).toContainText('확인했어요');
  await expect(page.locator('.hg-toast')).toBeInViewport();

  // 2026-12-18 사용자 결정: 0원도 ‘확인’ 상태다(건너뛰기는 없앰)
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('.hg-transfer__open', { hasText: '청약' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: '다른 금액으로 했어요' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '확인' }).click();
  // 저축·투자 줄 Toast는 지출 줄(‘확인했어요’)과 문구가 다르다
  await expect(page.locator('.hg-toast')).toContainText('청약 0원으로 체크했어요');
  await expect(page.locator('.hg-toast')).toBeInViewport();

  // 키보드가 열려 화면이 줄어든 만큼 작은 높이에서도 겹치지 않음
  await page.setViewportSize({ width: 390, height: 480 });
  await expect(page.locator('.hg-toast')).toBeInViewport();
});

test('바가 없는 화면은 토스트 자리 그대로(아래 여백 + 안전 영역)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/salary/archive');
  const v = await page.evaluate(() =>
    document.documentElement.style.getPropertyValue('--hg-bottom-bar-h'),
  );
  expect(v).toBe('');
});

test('W-21 지난 달 없음: 공통 빈 상태, 화면 가운데쯤, slate', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/salary/archive');
  const t = page.getByText('아직 지난 달 기록이 없어요');
  await expect(t).toBeVisible();
  const box = await t.boundingBox();
  expect(box?.y ?? 0).toBeGreaterThan(844 * 0.3);
  expect(box?.y ?? 0).toBeLessThan(844 * 0.6);
  const [color, slate] = await t.evaluate((el) => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--slate)';
    document.body.append(probe);
    const s = getComputedStyle(probe).color;
    probe.remove();
    return [getComputedStyle(el).color, s];
  });
  expect(color).toBe(slate);
});

// 2026-12-11 사용자 결정 “토스트 뜨고 그 외 화면 터치하면 토스트 없어지게, 공통으로”:
// 공통 Toast 하나가 맡는다(앱·로그인·어드민 모두). 유예 0.4초, 행동 버튼이 있는 토스트는 제외.
// 바깥 터치 자리는 **아무 일도 안 하는 곳**(머리 제목)이라야 한다: 누를 수 있는 것을 누르면
// 화면이 바뀌어 토스트가 그 때문에 닫히고, 테스트가 아무것도 못 잡는다
test('토스트 바깥을 누르면 닫힘: 0.4초 유예가 지난 뒤부터', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install({ time: NOW });
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/salary');
  const title = page.getByRole('heading', { name: /수입 체크$/ }).first(); // 2026-12-18: 제목은 “9월 수입 체크”
  await expect(title).toBeVisible();
  await page.locator('.hg-transfer__open', { hasText: '식비' }).click();
  await page.getByRole('button', { name: '계획대로 했어요' }).click();
  const toast = page.locator('.hg-toast');
  await expect(toast).toBeVisible();

  // 유예 안(시계를 멈춰 둠): 누른 손가락이 떨어지며 바로 닫히지 않는다
  await title.click();
  await expect(toast).toBeVisible({ timeout: 1000 });

  // 0.4초가 지나면 바깥 터치로 닫힌다(저절로 사라지는 4초보다 훨씬 전)
  await page.clock.runFor(500);
  await title.click();
  await expect(toast).toHaveCount(0, { timeout: 1000 });
});

test('행동 버튼이 있는 토스트(다시 시도)는 바깥을 눌러도 안 닫힘', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install({ time: NOW });
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.route('**/rest/v1/rpc/check_pay_line', (r) => r.fulfill({ status: 500, body: '{}' }));
  await page.goto('/salary');
  const title = page.getByRole('heading', { name: /수입 체크$/ }).first(); // 2026-12-18: 제목은 “9월 수입 체크”
  await page.locator('.hg-transfer__open', { hasText: '식비' }).click();
  await page.getByRole('button', { name: '계획대로 했어요' }).click();
  const toast = page.locator('.hg-toast', { hasText: '다시 시도' });
  await expect(toast).toBeVisible();
  await page.clock.runFor(500);
  await title.click();
  // 바깥을 눌러 닫히면 다시 시도할 기회가 사라진다
  await expect(toast).toBeVisible({ timeout: 1000 });
});

// 2026-12-11 사용자 제보 “마케팅 수신 동의하면 토스트가 뜨는데 다음 화면 넘어갈 때 토스트가
// 없어졌다가 다시 뜸. 이런 현상은 공통적으로 방지해야 할 듯”:
// 토스트는 아래 고정 바 위에 뜨는데(--hg-bottom-bar-h), 화면이 바뀌는 한 프레임 동안 떠나는 화면의
// 바는 사라지고 새 화면의 바는 아직 없어 값이 비었다. 그때 토스트가 64px 아래로 뚝 떨어졌다 돌아왔다
// (재어 봄: 58ms 84px → 59ms 빈 값 → 65ms 84px). 이제 뜬 순간의 값을 그 토스트가 들고 있는다(ToastHost).
test('화면이 바뀌어도 떠 있는 토스트는 자리를 지킨다(약관 → 온보딩, 마케팅 동의 결과)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockSupabase(page, { loginState: { state: 'new', needs_email: false } });
  await page.addInitScript(() => {
    sessionStorage.setItem('sweetwo.pending-provider', 'kakao');
    localStorage.setItem('sb-session-code-verifier', JSON.stringify('e2e-verifier'));
    localStorage.setItem('sweetwo.started', '1');
  });
  await page.goto('/auth/callback?code=e2e-code');
  await expect(page.getByRole('heading', { name: '약관에 동의해 주세요' })).toBeVisible();
  await page.getByRole('checkbox', { name: '모두 동의해요(선택 포함)' }).click();
  await page.getByRole('button', { name: '동의하고 계속하기' }).click();
  // 2026-12-14 사용자 제보 “약관 동의 토스트가 다음 화면 넘어가면 급하게 사라짐”:
  // 토스트는 화면이 바뀌어도 닫히지 않고 제 시간을 채운다(예전에는 carryToast가 화면 하나까지만 따라갔다)
  await expect(page.locator('.hg-toast')).toContainText('마케팅');
  await expect(page.getByRole('heading', { name: /이름이나 애칭/ })).toBeVisible();
  // 화면을 한 번 더 지나도(초대받은 사람은 약관 → 초대 링크 → 합류로 둘 이상 지난다) 그대로 떠 있다.
  // 다음 화면으로는 Enter로 간다 — 버튼을 ‘누르면’ 바깥 누르기로 닫히는 게 맞는 동작이라(2026-12-11),
  // 여기서 보려는 것은 ‘화면이 바뀌어서 닫히지는 않는다’는 쪽이다
  await page.getByLabel('내 이름이나 애칭을 알려 주세요').fill('예빈');
  await page.getByLabel('내 이름이나 애칭을 알려 주세요').press('Enter');
  await expect(page.locator('.hg-toast')).toContainText('마케팅');

  // 한 프레임짜리 튐은 샘플링으로 못 잡으니 규칙 자체를 본다: 떠 있는 토스트는 **뜬 순간의 바 높이**를
  // 바닥선으로 들고 있다(값이 비는 프레임에도 내려가지 않는다. 올라가는 것은 막지 않는다 — 아래 로그아웃 경우)
  const frozen = await page
    .locator('.hg-toasts')
    .evaluate((el) => (el as HTMLElement).style.getPropertyValue('--hg-toast-floor'));
  expect(frozen).toMatch(/^\d+px$/);
  expect(Number.parseInt(frozen, 10)).toBeGreaterThan(0);
});
