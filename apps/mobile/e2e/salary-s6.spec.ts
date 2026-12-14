import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { chanwoo, type MemDb, mockOnboarding, mockRealtime, seed } from './mocks';
import { checkRow, doneRow, goRow, skippedRow, uncheckRow } from './w02-row';

// QA 6구간(2026-11-12): W-02 다 끝난 달 한 줄(W-02 끝 없앰), 상대가 끝내도 이동 없음, 달성 되돌린 뒤 같은 화면 다시 축하,
// W-02a Toast·뒤로, W-05 그 체크리스트만(옛 링크·기간 밖·끝난 사이클), W-05 Realtime 강조.
// 찬우 350만 원 25일, 9월 월급(9.25 ~ 10.24): 청약 44만·내 집 마련 95만·고정지출 88만·식비(생활비 묶음) 88만·용돈 35만
const NOW = new Date('2026-10-07T10:00:00+09:00');
const REVIEW = new Date('2026-10-22T20:30:00+09:00');
type Line = Record<string, unknown>;
const linesOf = (db: MemDb) => db.checklists[0]?.pay_check_line as Line[];
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const PARTNER = {
  id: 'yebin',
  nickname: '예빈',
  side: 'bride',
  employment: 'regular',
  monthly_income: 2_700_000,
  payday: 10,
  payday_last: false,
  allowance: 270_000,
};
/** 합쳐서 모드(공동 체크리스트, 누구나 체크) */
function joint(db: MemDb) {
  Object.assign(db.space ?? {}, {
    couple_state: 'connected',
    partner_nickname: '예빈',
    joint_cycle_day: 25,
  });
  db.partner = PARTNER;
  for (const sp of db.splits) sp.owner_user_id = null;
  for (const c of db.checklists) c.owner_user_id = null;
  for (const g of db.goals) g.owner_user_id = null;
}
const byYebin = (l: Line | undefined, state = 'checked') =>
  l &&
  Object.assign(l, {
    state,
    checked_by: state === 'wait' ? null : 'yebin',
    checked_at: state === 'wait' ? null : '2026-10-07T01:00:00Z',
  });

async function open(page: Page, now = NOW, prep?: (db: MemDb) => void) {
  await page.clock.setFixedTime(now);
  const rt = await mockRealtime(page);
  const db = await mockOnboarding(page, { now });
  seed(db);
  prep?.(db);
  return { db, rt };
}

test('합쳐서: 상대가 줄을 끝내면 바로 바뀌고 2초 강조, 마지막 줄을 끝내도 이동 없이 다 확인 상태만 바뀜(Toast 없음)', async ({
  page,
}) => {
  const { db, rt } = await open(page, NOW, joint);
  linesOf(db)
    .slice(0, 4)
    .forEach((l) => Object.assign(l, { state: 'checked', checked_by: chanwoo.id }));
  await page.goto('/salary');
  await expect(page.locator('.hg-transfer').first()).toBeVisible();
  await expect.poll(() => rt.subscribed('pay_check_line')).toBeGreaterThan(0);
  const last = linesOf(db)[4];
  byYebin(last);
  rt.emit('pay_check_line', 'UPDATE', { id: last?.id, space_id: 'space-1', state: 'checked' });
  await expect(page.getByRole('heading', { name: '이번 달도 계획대로!' })).toBeVisible();
  await expect(page).toHaveURL(/\/salary$/);
  await expect(page.locator('.hg-toast')).toHaveCount(0);
  // 다 확인해도 같은 종이에 줄과 상대가 바꾼 표시가 바로 보임
  await expect(page.getByText('5개 모두 확인했어요')).toBeVisible();
  await expect(page.locator('.hg-transfer.is-changed')).toHaveCount(1);
  await expect(page.locator('.hg-transfer.is-changed')).toHaveCount(0, { timeout: 4000 });
});

test('달성 되돌린 뒤 같은 화면에서 다시 체크하면 다시 W-12(배경 있음), W-12a 고른 뒤 W-02로', async ({
  page,
}) => {
  test.setTimeout(60_000); // 체크, 체크 풀기, 다시 체크로 15~20초 걸려 병렬 부하에선 30초를 넘김
  const { db } = await open(page);
  const home = db.goals.find((g) => g.id === 'goal-h');
  if (!home) throw new Error('seed');
  Object.assign(home, { target_amount: 950_000, deadline: null });
  await page.goto('/salary');
  await checkRow(page, '내 집 마련');
  await expect(page).toHaveURL(/\/salary\/items\/goal-h\/achieved\?from=checklist$/);
  // 축하 배경(2026-11-12 D5)
  await expect(page.locator('main.hg-qmain.hg-celebrate-bg')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/salary$/);
  // 체크를 풀어 목표 금액 아래로 → 모으는 중(배지도 바로 사라짐)
  await doneRow(page, '내 집 마련').click();
  await page.getByRole('dialog').getByRole('button', { name: '체크 풀기' }).click();
  await expect.poll(() => home.status).toBe('active');
  await expect(goRow(page, '내 집 마련')).toBeVisible();
  // 새로 고치지 않고 다시 체크 → 다시 축하
  await checkRow(page, '내 집 마련');
  await expect(page).toHaveURL(/\/salary\/items\/goal-h\/achieved\?from=checklist$/);
  await axe(page);
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByRole('radio', { name: '계속 모을게요' }).click();
  // 2026-11-13: 고른 뒤 W-12b(다음 저금) → ‘나중에 할게요’면 W-02
  await expect(page).toHaveURL(/\/salary\/items\/goal-h\/next\?why=achieved&back=checklist$/);
  await expect(page.getByText('목표 금액을 지우고 계속 모을게요')).toBeVisible();
  await expect(page.getByRole('heading', { name: '다음엔 뭘 같이 모을까요?' })).toBeVisible();
  // 2026-12-09: 칩은 W-11과 같은 저축·투자 종류 6개 + ‘직접 정할게요’(두 사람 사이별 추천 칩은 없앰)
  await expect(page.getByRole('radio')).toHaveText([
    '목돈',
    '적금',
    '투자',
    '주식',
    '금',
    '연금',
    '직접 정할게요',
  ]);
  await page.getByRole('button', { name: '나중에 할게요' }).click();
  await expect(page).toHaveURL(/\/salary$/);
  // 이제 달성이 아니면 W-12 주소는 저금 상세로
  await page.goto('/salary/items/goal-h/achieved');
  await expect(page).toHaveURL(/\/salary\/items\/goal-h$/);
});

test('W-02a 다른 금액: 저장하면 Toast(되돌리기 없음), 0원은 못 함 Toast, 빈 칸이면 다음을 못 누름, 뒤로는 W-02', async ({
  page,
}) => {
  const { db } = await open(page);
  await page.goto('/salary');
  const living = () => linesOf(db).find((l) => l.kind === 'custom' && l.name === '식비');
  await page.locator('.hg-transfer__open', { hasText: '식비' }).click();
  await page.getByRole('button', { name: '다른 금액으로 했어요' }).click();
  await expect(page.getByRole('heading', { name: '식비, 이번 달은 얼마였어요?' })).toBeVisible();
  // 하드웨어(브라우저) 뒤로 = W-02
  await page.goBack();
  await expect(page.locator('.hg-datepill')).toHaveText('9월 25일 월 수입');
  await expect(page).toHaveURL(/\/salary$/);
  await page.locator('.hg-transfer__open', { hasText: '식비' }).click();
  await page.getByRole('button', { name: '다른 금액으로 했어요' }).click();
  const input = page.getByRole('textbox', { name: '얼마를 보냈어요?' });
  await input.fill('');
  await expect(page.getByRole('button', { name: '다음' })).toBeDisabled();
  await input.fill('700000');
  await expect(page.getByText('계획보다 180,000원 적어요')).toBeVisible();
  // 넓은 창(가리키는 화면)은 아래 바 ‘이전’, 좁은 창은 머리 ‹ ‘뒤로’
  await page.getByRole('button', { name: /^(뒤로|이전)$/ }).click();
  const leave = page.getByRole('alertdialog', { name: '그만둘까요?' });
  await expect(leave).toContainText('입력한 내용은 저장되지 않아요');
  await leave.getByRole('button', { name: '이어서 쓸게요' }).click();
  await expect(input).toHaveValue('700,000');
  await axe(page);
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page.locator('.hg-datepill')).toHaveText('9월 25일 월 수입');
  const toast = page.locator('.hg-toast');
  await expect(toast).toContainText('확인했어요');
  await expect.poll(() => living()?.actual).toBe(700_000);
  // 2026-12-04 사용자 결정: Toast ‘되돌리기’ 없음(줄을 다시 눌러 체크를 푼다)
  await expect(toast.getByRole('button', { name: '되돌리기' })).toHaveCount(0);
  await uncheckRow(page, '식비');
  await expect.poll(() => living()?.state).toBe('wait');
  // 0원 = 못 함 + Toast
  await page.locator('.hg-transfer__open', { hasText: '청약' }).click();
  await page.getByRole('button', { name: '다른 금액으로 했어요' }).click();
  await page.getByRole('textbox', { name: '얼마를 보냈어요?' }).fill('0');
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page.locator('.hg-toast')).toContainText('청약, 이번 달은 건너뛰었어요');
  await expect.poll(() => linesOf(db)[0]?.state).toBe('skipped');
  await expect(skippedRow(page, '청약')).toContainText('건너뜀');
});

test('W-05는 없앰(2026-11-15): 옛 알림 링크(/salary/review)는 기간 안이든 밖이든 월 수입 탭 W-02로', async ({
  page,
}) => {
  await open(page, REVIEW);
  await page.goto('/salary/review');
  await expect(page).toHaveURL(/\/salary$/);
  await page.goto('/salary/review?checklist=checklist-1');
  await expect(page).toHaveURL(/\/salary$/);
  await expect(page.locator('.hg-transfer__open', { hasText: '내 집 마련' })).toBeVisible();
});

test('W-02 체크리스트에는 ‘추가’가 없음(2026-11-18, 추가는 W-01에서만, 예전 S6-16)', async ({
  page,
}) => {
  await open(page);
  await page.goto('/salary');
  await expect(page.locator('.hg-transfer').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /추가/ })).toHaveCount(0);
});
