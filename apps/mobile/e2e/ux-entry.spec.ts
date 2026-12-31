import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { fakeBridge } from './fake-bridge';
import { chanwoo, emptyV22, type MemDb, mockOnboarding, mockV22Settings, seed } from './mocks';

// 2026-12-30 사용자 승인 UX 검수 회귀:
// ① S-11 내 정보·S-22 위젯 설정 금액도 금액 가리기(11 공통 8·9장)
// ② 홈 H-15 ‘수입 체크’로 W-02에 들어오면 내 칩에 보이는 내 남은 줄이 없고 남은 줄(파트너 몫·주인 없는 줄)이 있을 때 ‘두 사람’ 칩으로 시작(20 W-02)
// ③ S-12 ‘활동 기록’ → ‘알림 보기’(경로 /notifications 그대로, 25 S-12 2a)

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');
const PARTNER = {
  id: 'yebin',
  nickname: '예빈',
  side: 'bride',
  employment: 'regular',
  monthly_income: 2_700_000,
  payday: 10,
  payday_last: false,
  allowance: null,
};
type Line = Record<string, unknown>;
const linesOf = (db: MemDb) => (db.checklists[0]?.pay_check_line ?? []) as Line[];
const mark = (l: Line, by: string) =>
  Object.assign(l, { state: 'checked', checked_by: by, checked_at: '2026-09-26T01:00:00Z' });

/** 찬우 + 예빈 연결. 확인 줄 다섯 중 넷은 찬우 몫, 마지막(용돈)은 예빈 몫 */
async function connected(page: Page, prep?: (db: MemDb) => void) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.v22 = emptyV22();
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
  db.partner = { ...PARTNER };
  for (const sp of db.splits) sp.owner_user_id = null;
  for (const ch of db.checklists) ch.owner_user_id = null;
  const ls = linesOf(db);
  ls.forEach((l, i) => (l.user_id = i === ls.length - 1 ? PARTNER.id : chanwoo.id));
  prep?.(db);
  return db;
}
const mineDone = (db: MemDb) => {
  for (const l of linesOf(db)) if (l.user_id === chanwoo.id) mark(l, chanwoo.id);
};
const owners = (page: Page) => page.getByRole('group', { name: '누구 몫이에요?' });
const chip = (page: Page, name: string) => owners(page).getByRole('button', { name });
const homeCheck = (page: Page) => page.locator('.hg-inccard').nth(0);

test.describe('② 홈 수입 체크 → W-02 첫 칩', () => {
  test('내 몫은 끝나고 파트너 몫만 남으면 ‘두 사람’으로 시작, 직접 고른 뒤·탭을 바꿔도 그대로, 뒤로는 홈', async ({
    page,
  }) => {
    const db = await connected(page, mineDone);
    await page.goto('/');
    await homeCheck(page).click();
    await expect(page).toHaveURL(/\/salary$/);
    await expect(chip(page, '두 사람')).toHaveAttribute('aria-pressed', 'true');
    await expect(chip(page, '찬우')).toHaveAttribute('aria-pressed', 'false');
    // 상단 금액 읽기 이름(hg-sr)은 그대로
    await expect(page.locator('.hg-w02hero__amtrow .hg-sr')).toHaveText('두 사람의 월 수입');
    // 예빈 몫(용돈)이 남아 보이고 체크는 내 몫만(권한 그대로): 내 줄 넷만 체크 칸
    await expect(page.getByRole('tab', { name: '남음 1' })).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(4);
    await axe(page);
    // 직접 고르면 다시 그려도·밑줄 탭을 바꿔도 저절로 바뀌지 않음
    await chip(page, '찬우').click();
    await expect(chip(page, '찬우')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('tab', { name: /^완료/ }).click();
    await page.getByRole('tab', { name: /^전체/ }).click();
    await expect(chip(page, '찬우')).toHaveAttribute('aria-pressed', 'true');
    // 체크를 풀어도(내 몫이 다시 남음) 칩은 그대로
    await page.locator('.hg-transfer--act', { hasText: '청약' }).getByRole('checkbox').click();
    await page.getByRole('dialog').getByRole('button', { name: '체크 해제하기' }).click();
    await expect.poll(() => linesOf(db)[0]?.state).toBe('wait');
    await expect(chip(page, '찬우')).toHaveAttribute('aria-pressed', 'true');
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
  });

  test('내 몫이 남아 있으면 내 칩으로 시작', async ({ page }) => {
    await connected(page);
    await page.goto('/');
    await expect(homeCheck(page)).toContainText('4개 남음');
    await homeCheck(page).click();
    await expect(chip(page, '찬우')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.hg-w02hero__amtrow .hg-sr')).toHaveText('찬우의 월 수입');
  });

  test('파트너 정보를 늦게 받아도 받은 뒤 한 번 ‘두 사람’으로 정함', async ({ page }) => {
    await connected(page, mineDone);
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    await page.route('**/rest/v1/rpc/partner_profile*', async (route) => {
      await gate;
      await route.fallback();
    });
    await page.goto('/');
    await homeCheck(page).click();
    await expect(page).toHaveURL(/\/salary$/);
    await expect(owners(page)).toHaveCount(0);
    release();
    await expect(chip(page, '두 사람')).toHaveAttribute('aria-pressed', 'true');
  });

  test('다른 입구(주소로 바로)는 파트너 몫만 남아도 내 칩', async ({ page }) => {
    await connected(page, mineDone);
    await page.goto('/salary');
    await expect(chip(page, '찬우')).toHaveAttribute('aria-pressed', 'true');
    // 같은 데이터라도 홈 카드로 들어오면 ‘두 사람’
    await page.goto('/');
    await homeCheck(page).click();
    await expect(chip(page, '두 사람')).toHaveAttribute('aria-pressed', 'true');
  });

  test('seed 기본 주인 없는(null) 예전 ‘같이’ 줄만 남으면 내 칩은 빈 목록이라 ‘두 사람’으로 시작', async ({
    page,
  }) => {
    // connected()의 user_id 지정을 쓰지 않고 seed(db) 기본 null 줄 그대로(실제 재현)
    await page.clock.setFixedTime(NOW);
    const db = await mockOnboarding(page, { now: NOW });
    seed(db);
    db.v22 = emptyV22();
    Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
    db.partner = { ...PARTNER };
    for (const sp of db.splits) sp.owner_user_id = null;
    for (const ch of db.checklists) ch.owner_user_id = null;
    const waiting = linesOf(db).filter((l) => l.state === 'wait');
    expect(waiting.length).toBeGreaterThan(0);
    expect(waiting.every((l) => l.user_id == null)).toBe(true);
    await page.goto('/');
    // 홈 ‘남음’은 주인 없는 줄도 센다(집계 그대로)
    await expect(homeCheck(page)).toContainText(`${waiting.length}개 남음`);
    await homeCheck(page).click();
    await expect(page).toHaveURL(/\/salary$/);
    await expect(chip(page, '두 사람')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('tab', { name: `남음 ${waiting.length}` })).toBeVisible();
    // 같은 데이터라도 내 칩을 고르면 빈 목록(그래서 두 사람으로 연다)
    await chip(page, '찬우').click();
    await expect(page.getByText('체크할 항목이 없어요')).toBeVisible();
  });

  test('혼자 쓰기는 칩 없이 그대로', async ({ page }) => {
    await connected(page, (db) => {
      db.partner = null;
      Object.assign(db.space ?? {}, { couple_state: 'solo', partner_nickname: null });
      for (const l of linesOf(db)) l.user_id = chanwoo.id;
      mark(linesOf(db)[0] as Line, chanwoo.id);
    });
    await page.goto('/');
    await homeCheck(page).click();
    await expect(page).toHaveURL(/\/salary$/);
    await expect(page.getByRole('tab', { name: /^전체 5$/ })).toBeVisible();
    await expect(owners(page)).toHaveCount(0);
  });
});

test('① S-11 내·상대 월 수입과 예약 금액, S-22 매달 금액은 금액 가리기를 따름(끄면 다시 보임)', async ({
  page,
}) => {
  const db = await connected(page);
  const v = await mockV22Settings(page, db, NOW);
  v.salaryChanges.push({
    id: '00000000-0000-4000-8000-000000000099',
    user_id: chanwoo.id,
    space_id: 'space-1',
    amount: 1_600_000,
    effective_from: '2026-11-01',
    until_month: null,
    revert_amount: null,
    applied_at: null,
    reverted_at: null,
    cancelled_at: null,
    created_at: '2026-10-01T00:00:00Z',
  });
  await fakeBridge(page, { signedIn: true, widgetSettings: true });
  const setMask = async (on: boolean) => {
    await page.evaluate((v) => localStorage.setItem('sweetwo.masked', v), on ? '1' : '0');
    await page.reload();
  };
  const mine = page.getByRole('button', { name: /^내 월 수입/ });
  const partnerRow = page.locator('.hg-listrow', { hasText: '예빈님 월 수입' });
  await page.goto('/settings/me');
  await expect(mine).toContainText('3,500,000원');
  await expect(page.getByText(/2026년 11월부터 1,600,000원/)).toBeVisible();
  await setMask(true);
  await expect(mine).not.toContainText('3,500,000원');
  await expect(mine).toContainText('•••');
  await expect(mine).toHaveAccessibleName(/가려진 금액/);
  await expect(mine).not.toHaveAccessibleName(/3,500,000/);
  await expect(partnerRow).not.toContainText('2,700,000원');
  await expect(partnerRow).toContainText('•••');
  await expect(page.getByText(/2026년 11월부터 •••/)).toBeVisible();
  await expect(page.getByText(/1,600,000원/)).toHaveCount(0);
  await axe(page);
  await setMask(false);
  await expect(mine).toContainText('3,500,000원');
  await expect(partnerRow).toContainText('2,700,000원');
  await expect(page.getByText(/2026년 11월부터 1,600,000원/)).toBeVisible();

  // S-22 위젯 설정: 저축·투자 줄의 “매달 {금액}”
  await page.goto('/settings/widgets');
  // 2026-12-31 #715: 맨 위 ‘자동 선택’ 라디오 설명에도 ‘매달’이 들어가 금액이 있는 줄만 집는다
  const radios = page.getByRole('radio', { name: /매달 (?:[\d,]+원|가려진 금액)/ });
  await expect(radios.first()).toHaveAccessibleName(/매달 [\d,]+원/);
  await setMask(true);
  await expect(radios.first()).toHaveAccessibleName(/매달 가려진 금액/);
  await expect(page.locator('.hg-choice__sub', { hasText: /매달 [\d,]+원/ })).toHaveCount(0);
  await axe(page);
  await setMask(false);
  await expect(radios.first()).toHaveAccessibleName(/매달 [\d,]+원/);
});

// 2026-12-31 사용자 승인 S-10 개선안: 위젯은 금액 가리기 바로 아래(같은 묶음), 가이드 모아보기는 도움말 바로 위(같은 묶음)
const settingsGroups = (page: Page) =>
  page
    .locator('main .hg-stack > .hg-list')
    .evaluateAll((els) =>
      els.map((el) =>
        [...el.querySelectorAll('.hg-listrow__label, .hg-toggle__label')].map((n) =>
          (n.textContent ?? '').trim(),
        ),
      ),
    );

test('S-10 순서: 위젯은 금액 가리기 바로 아래, 가이드 모아보기는 도움말 바로 위, 금액 가리기 도움말', async ({
  page,
}) => {
  const db = await connected(page);
  await mockV22Settings(page, db, NOW);
  await fakeBridge(page, { signedIn: true, widgetSettings: true });
  await page.goto('/settings');
  await expect(page.getByText('이 기기에서만 금액을 가려요.', { exact: true })).toBeVisible();
  await expect(page.getByText(/모든 금액을/)).toHaveCount(0);
  const groups = await settingsGroups(page);
  const mid = groups.find((g) => g.includes('금액 가리기')) ?? [];
  expect(mid.slice(-2)).toEqual(['금액 가리기', '위젯']);
  expect(mid).not.toContain('가이드 모아보기');
  const last = groups.find((g) => g.includes('도움말')) ?? [];
  expect(last.slice(0, 2)).toEqual(['가이드 모아보기', '도움말']);
  expect(last).not.toContain('위젯');
  await axe(page);
});

test('S-10 순서: 위젯 브리지가 없으면 위젯 줄은 없음(표시 조건 그대로)', async ({ page }) => {
  const db = await connected(page);
  await mockV22Settings(page, db, NOW);
  await page.goto('/settings');
  await expect(page.getByText('이 기기에서만 금액을 가려요.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '위젯', exact: true })).toHaveCount(0);
  const groups = await settingsGroups(page);
  expect((groups.find((g) => g.includes('금액 가리기')) ?? []).at(-1)).toBe('금액 가리기');
  expect((groups.find((g) => g.includes('도움말')) ?? []).slice(0, 2)).toEqual([
    '가이드 모아보기',
    '도움말',
  ]);
});

test('③ S-12 ‘알림 보기’ 줄은 알림 화면(/notifications)으로', async ({ page }) => {
  const db = await connected(page);
  await mockV22Settings(page, db, NOW);
  await page.goto('/settings/couple');
  await expect(page.getByRole('button', { name: '활동 기록' })).toHaveCount(0);
  await page.getByRole('button', { name: '알림 보기' }).click();
  await expect(page).toHaveURL(/\/notifications$/);
});
