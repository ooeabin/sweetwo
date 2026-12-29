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

// v2.2 돈 기록(20 W-20 수입 추가하기, W-10b 바로잡기, W-10c 잔액 맞추기, W-14·W-14a 사용할 곳 메모, ADR 0009 결정 4, F1·F3·G7·G11).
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

test('W-20 수입 추가하기: 저장하면 수입 기록으로 바로 돌아간다', async ({
  page,
}) => {
  const { s } = await open(page, '/salary');
  // 2026-12-18: W-02 수입 줄을 없애 W-20b로 바로 간다
  await page.goto('/salary/money-in/list');
  await page.getByRole('button', { name: /수입 추가하기/ }).click();
  await expect(page.getByRole('heading', { name: '추가 수입이 있나요?' })).toBeVisible();
  // 칩은 미리 고른 값 없음, 받은 날은 오늘
  await expect(page.getByRole('button', { name: '상여' })).toHaveAttribute('aria-pressed', 'false');
  await expect(
    // 날짜 표기 앱 공통 “2026. 10/7(수)”(2026-12-29)
    page.getByRole('button', { name: /^받은 날, 2026\. 10\/7\(수\)/ }),
  ).toBeVisible();
  await page.getByLabel('얼마를 받았어요?').fill('3000000');
  await expect(page.getByRole('button', { name: '저장하기' })).toBeDisabled();
  await page.getByRole('button', { name: '가족이 보태 줬어요' }).click();
  await axe(page);
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(/\/salary\/money-in\/list$/);
  await expect(page.getByText('수입을 추가했어요')).toBeVisible();
  await expect(page.getByText('+3,000,000원')).toBeVisible();
  expect(s.moneyIns).toMatchObject([{ amount: 3_000_000, kind: 'family' }]);
  expect(s.moves).toEqual([]);
});

test('템플릿에서 수입 추가 후 저장하면 입력한 사람의 수입에 합산되고 초안이 남는다', async ({ page }) => {
  const { db, s } = await open(page, '/salary/plan/current', (db, saving) => {
    db.partner = {
      id: 'yebin',
      nickname: '예빈',
      side: 'bride',
      employment: 'regular',
      monthly_income: 2_700_000,
      payday: 10,
      payday_last: false,
      allowance: 0,
    };
    const existing = { space_id: 'space-1', created_at: NOW.toISOString(), deleted_at: null };
    saving.moneyIns.push(
      { ...existing, id: 'previous', owner_user_id: chanwoo.id, amount: 200_000, kind: 'bonus', source: 'manual', received_on: '2026-09-30' },
      { ...existing, id: 'automatic', owner_user_id: chanwoo.id, amount: 3_500_000, kind: 'salary', source: 'payday_auto', received_on: '2026-10-01' },
      { ...existing, id: 'partner-bonus', owner_user_id: 'yebin', amount: 400_000, kind: 'bonus', source: 'manual', received_on: '2026-10-02' },
    );
  });
  await page.getByRole('button', { name: '식비 880,000원' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('textbox', { name: '찬우', exact: true }).fill('360000');
  await sheet.getByRole('button', { name: '확인' }).click();
  await expect(page.getByRole('button', { name: '식비 800,000원' })).toBeVisible();
  // 2026-12-17: 수입 기록 입구는 요약의 큰 금액(밑줄)
  const records = page.locator('.hg-plansum__amtbtn');
  await expect(records).toBeVisible();
  const templateUrl = page.url();
  await records.click();
  const recordsUrl = /\/salary\/money-in\/list$/;
  await expect(page).toHaveURL(recordsUrl);
  await page.getByRole('button', { name: '수입 추가하기' }).click();
  await expect(page.getByRole('heading', { name: '추가 수입이 있나요?' })).toBeVisible();
  await page.getByLabel('얼마를 받았어요?').fill('1000000');
  await page.getByRole('button', { name: '상여' }).click();
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(recordsUrl);
  await expect(page.getByText('수입을 추가했어요')).toBeVisible();
  await expect(page.getByRole('heading', { name: '수입 기록' })).toBeVisible();
  await expect(page.getByText('예빈님 월 수입', { exact: true })).toBeVisible();
  await expect(page.getByText('예빈님 상여', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '400,000원 기록 메뉴' })).toHaveCount(0);
  // 2026-12-17: 새 기록이 맨 아래(오래된 것부터)
  const rows = page.locator('.hg-list .hg-listrow__value');
  await expect(rows.last()).toHaveText('+1,000,000원');
  await page.goBack();
  await expect(page).toHaveURL(templateUrl);
  await expect(page.getByRole('button', { name: '식비 800,000원' })).toBeVisible();
  // 2026-12-17: 사람 줄은 보여 주기만(고치기는 수입 기록에서)
  await expect(page.locator('.hg-plansum__people')).toContainText('찬우 4,500,000원');
  await expect(page.locator('.hg-plansum__people')).toContainText('예빈 3,100,000원');
  await expect(page.locator('.hg-plansum__amt')).toHaveText('7,600,000원');
  // 2026-12-18: 사람별 남은 금액은 범례 ‘미계획’ 줄 오른쪽에 나눠 보인다(따로 두던 묶음은 없앰)
  const remains = page.locator('.hg-plansum__lpeople > span');
  await expect(remains).toHaveCount(2);
  await expect(remains.nth(0)).toContainText('찬우');
  await expect(remains.nth(1)).toContainText('예빈');
  const won = (t: string) => Number(t.replace(/[^0-9-]/g, '')) * (t.includes('-') ? -1 : 1);
  const each = await remains.locator('.hg-plansum__perval').allInnerTexts();
  // 둘의 남은 금액 합 = 두 사람 ‘정기 월 수입’ 합 − 계획한 줄 합(미계획과 같은 기준).
  // 줄 금액은 아직 저장하지 않은 초안이라 db가 아니라 화면의 묶음 합계로 센다
  const incomeSum =
    Number(db.me.monthly_income ?? 0) +
    Number((db.partner as { monthly_income?: number }).monthly_income ?? 0);
  const sums = await page.locator('.hg-plancard__sum').allInnerTexts();
  const plannedSum = sums.reduce((t, v) => t + won(v), 0);
  expect(each.reduce((t, v) => t + won(v), 0)).toBe(incomeSum - plannedSum);
  expect(db.splits[0]?.split_line.find((line) => line.name === '식비')?.amount).toBe(880_000);
  expect(s.moneyIns.at(-1)).toMatchObject({ amount: 1_000_000, kind: 'bonus', owner_user_id: chanwoo.id });
  expect(s.moves).toEqual([]);
});

test('W-14 사용할 곳 메모: 추가 → ‘냈어요’는 표시만(2026-12-17 모은 금액 없앰)', async ({ page }) => {
  const { s } = await open(page, '/salary/items/goal-h/notes');
  await expect(page.getByRole('heading', { name: '사용할 곳 메모 내 집 마련' })).toBeVisible();
  await expect(page.getByText('아직 메모가 없어요')).toBeVisible();
  await page.getByRole('button', { name: '메모 추가' }).click();
  await page.getByLabel('모은 금액을 어디에 사용할 거예요?').fill('예식장 잔금');
  await fillAmount(page, '얼마쯤 들어요?', 2_500_000);
  // 2026-11-24: 날짜는 한 줄 + 달력 시트
  await pickDate(page, '언제 내요?', '2026-12-03');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(/\/salary\/items\/goal-h\/notes$/);
  await expect(page.getByText('12월 3일, 2,500,000원')).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: '예식장 잔금 냈어요' }).click();
  const sheet = page.getByRole('dialog', { name: '예식장 잔금, 냈다고 표시할까요?' });
  await expect(sheet).toBeVisible();
  await axe(page);
  await sheet.getByRole('button', { name: '표시할게요' }).click();
  await expect(page.getByText('예식장 잔금, 냈다고 표시했어요')).toBeVisible();
  expect(s.notes[0]).toMatchObject({ paid: true });
  // 모은 금액이 없어 돈 움직임도 생기지 않는다
  expect(s.moves).toEqual([]);
});

test('W-20b: 수입 기록 수정과 삭제(2026-12-17 저축·투자 나눠 넣기 없앰)', async ({ page }) => {
  test.setTimeout(90_000);
  const { s } = await open(page, '/salary/plan#saving', (_, saving) => {
    saving.moneyIns.push({
      id: 'in-1',
      space_id: 'space-1',
      owner_user_id: chanwoo.id,
      amount: 500_000,
      received_on: '2026-10-07',
      kind: 'bonus',
      source: 'manual',
      created_at: NOW.toISOString(),
      deleted_at: null,
    });
    // 2026-12-17 사용자 결정 “월 수입은 지우기가 되면 안 되는데”: 서버가 만든 월 수입 줄
    saving.moneyIns.push({
      id: 'in-auto',
      space_id: 'space-1',
      owner_user_id: chanwoo.id,
      amount: 4_800_000,
      received_on: '2026-10-25',
      kind: 'salary',
      source: 'payday_auto',
      created_at: NOW.toISOString(),
      deleted_at: null,
    });
  });

  await page.locator('.hg-plansum__amtbtn').click();
  await expect(page.getByRole('heading', { name: '수입 기록' })).toBeVisible();
  await expect(page.getByText(/저축·투자에/)).toHaveCount(0);
  await axe(page);
  await page.getByRole('button', { name: '500,000원 기록 메뉴' }).click();
  await page.getByRole('menuitem', { name: '고치기' }).click();
  await expect(page.getByLabel('얼마를 받았어요?')).toHaveValue('500,000');
  await page.getByLabel('얼마를 받았어요?').fill('700000');
  await page.getByRole('button', { name: '환급' }).click();
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByText('수입 기록을 고쳤어요')).toBeVisible();
  expect(s.moneyIns[0]).toMatchObject({ amount: 700_000, kind: 'refund' });
  // 지우기: 2026-12-04 ‘확인창 기준’ — 확인창으로 묻고 되돌리기는 없음
  await page.goto('/salary/money-in/list');
  await page.getByRole('button', { name: '700,000원 기록 메뉴' }).click();
  await page.getByRole('menuitem', { name: '지우기' }).click();
  const del = page.getByRole('alertdialog', { name: /지울까요\?$/ });
  await expect(del.getByText('지우면 되돌릴 수 없어요')).toBeVisible();
  await del.getByRole('button', { name: '지울게요' }).click();
  await expect(page.getByText('수입 기록을 지웠어요')).toBeVisible();
  await expect(page.getByRole('button', { name: '700,000원 기록 메뉴' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '되돌리기' })).toHaveCount(0);
  // 월 수입(자동) 줄은 ⋯에 ‘고치기’만 있고 지울 수 없음
  await page.getByRole('button', { name: '4,800,000원 기록 메뉴' }).click();
  await expect(page.getByRole('menuitem', { name: '고치기' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: '지우기' })).toHaveCount(0);
});
