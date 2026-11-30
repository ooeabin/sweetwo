import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { pickDate } from './wheel';
import {
  chanwoo,
  type MemDb,
  mockOnboarding,
  mockSaving,
  newSavingDb,
  type SavingDb,
  seed,
} from './mocks';
import { fillAmount } from './form';

// v2.2 돈 기록(20 W-20·W-20a 수입 입력하기, W-10b 바로잡기, W-10c 잔액 맞추기, W-14·W-14a 쓸 곳 메모, ADR 0009 결정 4, F1·F3·G7·G11).
// 찬우 ‘내 집 마련’(목표 1억 5,000만, 이미 모은 300만). 바로잡기 상대 문구는 찬우·예빈 두 계정(묶음)
const NOW = new Date('2026-10-07T10:00:00+09:00');
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};

async function open(page: Page, url: string, prep?: (db: MemDb, s: SavingDb) => void) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const h = db.goals.find((g) => g.id === 'goal-h');
  if (h) h.start_saved = 3_000_000;
  const s = newSavingDb();
  prep?.(db, s);
  await mockSaving(page, db, s, chanwoo.id);
  await page.goto(url);
  return { db, s };
}

test('W-20 수입 입력하기 → W-20a 저금에 나눠 넣기: 남은 금액, 넘치면 막음, 저금 내역에 기록', async ({
  page,
}) => {
  const { s } = await open(page, '/salary');
  await page.getByRole('group', { name: '이번 달 수입' }).getByRole('button').click();
  await page.getByRole('button', { name: /수입 입력하기/ }).click();
  await expect(page.getByRole('heading', { name: '얼마를 받았어요?' })).toBeVisible();
  // 칩은 미리 고른 값 없음, 받은 날은 오늘
  await expect(page.getByRole('button', { name: '상여' })).toHaveAttribute('aria-pressed', 'false');
  await expect(
    page.getByRole('button', { name: /^받은 날, 2026년 10월 7일 \(수\)/ }),
  ).toBeVisible();
  await page.getByLabel('얼마를 받았어요?').fill('3000000');
  await expect(page.getByRole('button', { name: '다음' })).toBeDisabled();
  await page.getByRole('button', { name: '가족이 보태 줬어요' }).click();
  await axe(page);
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page.getByRole('heading', { name: '저축·투자에 얼마씩 넣을까요?' })).toBeVisible();
  await expect(page.getByText('수입 3,000,000원 중 아직 안 넣은 3,000,000원')).toBeVisible();
  await page.getByLabel('내 집 마련', { exact: true }).fill('1000000');
  await expect(page.getByText('수입 3,000,000원 중 아직 안 넣은 2,000,000원')).toBeVisible();
  await page.getByLabel('청약', { exact: true }).fill('5000000');
  await expect(page.getByText('수입보다 많이 넣을 수 없어요')).toBeVisible();
  await expect(page.getByRole('button', { name: '넣기', exact: true })).toBeDisabled();
  await page.getByLabel('청약', { exact: true }).fill('');
  await axe(page);
  await page.getByRole('button', { name: '넣기', exact: true }).click();
  // 입구가 W-20b 맨 위 ‘+ 수입 입력하기’(2026-11-23)라 끝나면 W-20b로 돌아옴
  await expect(page).toHaveURL(/\/salary\/money-in\/list$/);
  await expect(page.getByText('저축·투자 1개에 1,000,000원 넣었어요')).toBeVisible();
  expect(s.moneyIns[0]).toMatchObject({ amount: 3_000_000, kind: 'family' });
  expect(s.moves).toMatchObject([
    { goal_id: 'goal-h', kind: 'in', amount: 1_000_000, money_in_id: 'in-1' },
  ]);
  await page.goto('/salary/items/goal-h');
  await expect(page.getByText('수입에서 넣었어요')).toBeVisible();
  await expect(page.getByText('+1,000,000원')).toBeVisible();
  await expect(page.getByText('4,000,000원', { exact: true }).first()).toBeVisible();
});

test('W-20a ‘저금에 안 넣을게요’(R4-7): 기록만, W-02 수입 카드에 합으로 보임', async ({ page }) => {
  const { s } = await open(page, '/salary');
  await page.getByRole('group', { name: '이번 달 수입' }).getByRole('button').click();
  await page.getByRole('button', { name: /수입 입력하기/ }).click();
  await page.getByLabel('얼마를 받았어요?').fill('1000000');
  await page.getByRole('button', { name: '상여' }).click();
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page.getByRole('heading', { name: '저축·투자에 얼마씩 넣을까요?' })).toBeVisible();
  await page.getByLabel('내 집 마련', { exact: true }).fill('300000');
  await page.getByRole('button', { name: '저축·투자에 안 넣을게요' }).click();
  await expect(page).toHaveURL(/\/salary\/money-in\/list$/);
  await expect(page.getByText('수입을 입력했어요')).toBeVisible();
  await page.goto('/salary');
  expect(s.moneyIns[0]).toMatchObject({ amount: 1_000_000, kind: 'bonus' });
  expect(s.moves).toEqual([]);
  const got = page.getByRole('group', { name: '이번 달 수입' });
  // 2026-11-23 W-02 수입 한 줄: “이번 달 수입 100만 원 ›”가 W-20b
  await expect(got).toContainText('1,000,000원');
  await axe(page);
  await got.getByRole('button').click();
  await expect(page).toHaveURL(/\/salary\/money-in\/list$/);
});

test('W-10c 실제 잔액 맞추기: 비운 칸은 그대로, 차이만큼 바로잡기', async ({ page }) => {
  const { s } = await open(page, '/salary/plan#saving');
  await page.getByRole('button', { name: '더 보기' }).click(); // W-01 머리 ⋯(2026-11-26 ‘W-01 정리 A안’)
  await page.getByRole('menuitem', { name: '통장 잔액과 맞추기' }).click();
  await expect(
    page.getByRole('heading', { name: '통장 잔액과 모은 금액을 맞춰 볼까요?' }),
  ).toBeVisible();
  await expect(page.getByText('지금 모은 금액 3,000,000원')).toBeVisible();
  await page.getByLabel('내 집 마련').fill('2500000');
  await axe(page);
  await page.getByRole('button', { name: '맞추기' }).click();
  await expect(page.getByText('저축·투자 1개를 실제 잔액과 맞췄어요')).toBeVisible();
  expect(s.moves).toMatchObject([
    { goal_id: 'goal-h', kind: 'out', amount: 500_000, reason_code: 'reconcile' },
  ]);
  expect(s.reconciledAt[chanwoo.id]).toBeTruthy();
});

test('W-14 쓸 곳 메모: 추가 → ‘냈어요’ “모은 금액에서 2,500,000원 뺄까요?” → 뺄게요, 되돌리기', async ({
  page,
}) => {
  const { s } = await open(page, '/salary/items/goal-h/notes');
  await expect(page.getByRole('heading', { name: '쓸 곳 메모 내 집 마련' })).toBeVisible();
  await expect(page.getByText('아직 메모가 없어요')).toBeVisible();
  await page.getByRole('button', { name: '메모 추가' }).click();
  await page.getByLabel('모은 금액을 어디에 쓸 거예요?').fill('예식장 잔금');
  await fillAmount(page, '얼마쯤 들어요?', 2_500_000);
  // 2026-11-24: 날짜는 한 줄 + 달력 시트
  await pickDate(page, '언제 내요?', '2026-12-03');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(/\/salary\/items\/goal-h\/notes$/);
  await expect(page.getByText('12월 3일, 2,500,000원')).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: '예식장 잔금 냈어요' }).click();
  const sheet = page.getByRole('dialog', { name: '모은 금액에서 2,500,000원 뺄까요?' });
  await expect(sheet).toBeVisible();
  await axe(page);
  await sheet.getByRole('button', { name: '뺄게요' }).click();
  await expect(page.getByText('모은 금액에서 2,500,000원 뺐어요')).toBeVisible();
  expect(s.moves).toMatchObject([{ kind: 'out', amount: 2_500_000, reason_code: 'note_paid' }]);
  expect(s.notes[0]).toMatchObject({ paid: true });
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect.poll(() => s.notes[0]?.paid).toBe(false);
  expect(s.moves[0]?.deleted_at).toBeTruthy();
});

test('W-20a ‘나머지 모두 넣기’, W-20b 수입 기록: 고치기, 지우기(넣은 금액도) → 되돌리기', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const { s } = await open(page, '/salary/money-in?back=%2Fsalary%2Fitems%2Fgoal-h');
  await page.getByLabel('얼마를 받았어요?').fill('500000');
  await page.getByRole('button', { name: '상여' }).click();
  await page.getByRole('button', { name: '다음' }).click();
  // 2026-11-23: ‘나머지 모두 넣기’는 입력 중인(포커스) 칸에만
  await expect(page.getByRole('button', { name: '청약에 나머지 모두 넣기' })).toHaveCount(0);
  await page.getByLabel('청약', { exact: true }).focus();
  await page.getByRole('button', { name: '청약에 나머지 모두 넣기' }).click();
  await expect(page.getByLabel('청약', { exact: true })).toHaveValue('500,000');
  await expect(page.getByText('수입 500,000원 중 아직 안 넣은 0원')).toBeVisible();
  await page.getByRole('button', { name: '넣기', exact: true }).click();
  await expect(page.getByText('저축·투자 1개에 500,000원 넣었어요')).toBeVisible();

  // W-20b: W-01 머리 ⋯ → 수입 기록(2026-11-26 묶음 ⋯를 머리 ⋯로 옮김)
  await page.goto('/salary/plan#saving');
  await page.getByRole('button', { name: '더 보기' }).click();
  await page.getByRole('menuitem', { name: '수입 기록' }).click();
  await expect(page.getByRole('heading', { name: '수입 기록' })).toBeVisible();
  await expect(page.getByText(/저축·투자에 500,000원 넣었어요/)).toBeVisible();
  await axe(page);
  // 고치기: 넣은 금액보다 적게는 못 고침
  await page.getByRole('button', { name: '500,000원 기록 메뉴' }).click();
  await page.getByRole('menuitem', { name: '고치기' }).click();
  await expect(page.getByLabel('얼마를 받았어요?')).toHaveValue('500,000');
  await page.getByLabel('얼마를 받았어요?').fill('300000');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByText('저축·투자에 넣은 금액보다 적게 고칠 수 없어요')).toBeVisible();
  await page.getByLabel('얼마를 받았어요?').fill('700000');
  await page.getByRole('button', { name: '환급' }).click();
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByText('수입 기록을 고쳤어요')).toBeVisible();
  expect(s.moneyIns[0]).toMatchObject({ amount: 700_000, kind: 'refund' });
  // 지우기: 넣은 금액도 빠짐 → 되돌리기
  await page.goto('/salary/money-in/list');
  await page.getByRole('button', { name: '700,000원 기록 메뉴' }).click();
  await page.getByRole('menuitem', { name: '지우기' }).click();
  await expect(page.getByText('수입 기록과 저축·투자에 넣은 금액을 지웠어요')).toBeVisible();
  expect(s.moves.every((m) => m.deleted_at)).toBe(true);
  await expect(page.getByRole('button', { name: '700,000원 기록 메뉴' })).toHaveCount(0);
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(page.getByRole('button', { name: '700,000원 기록 메뉴' })).toBeVisible();
  expect(s.moneyIns[0]?.deleted_at).toBeNull();
  expect(s.moves.filter((m) => !m.deleted_at)).toHaveLength(1);
});
