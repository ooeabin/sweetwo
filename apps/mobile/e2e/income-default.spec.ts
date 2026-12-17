import { test, expect, type Page } from '@playwright/test';
import { emptyV22, mockOnboarding, mockSaving, newSavingDb, seed } from './mocks';
import { checkRow } from './w02-row';

// W-02 수입 카드 기본값(월급)과 빈 템플릿 안내(20 W-02 6번·0b, 07 4장, 2026-11-20 사용자 결정).
// 기록 0건 → 월급 350만 원을 눌러 → 300만 원으로 고침 → 기록 1건 → 첫 확인 뒤에도 1건
async function open(page: Page, tweak?: (db: Awaited<ReturnType<typeof mockOnboarding>>) => void) {
  const now = new Date('2026-10-07T10:00:00+09:00');
  await page.clock.setFixedTime(now);
  const db = await mockOnboarding(page, { now });
  seed(db);
  db.v22 = emptyV22();
  tweak?.(db);
  const sv = newSavingDb();
  await mockSaving(page, db, sv, String(db.me.id));
  await page.goto('/salary');
  return { db, sv };
}

const LIST = /\/salary\/money-in\/list$/;

// W-02는 한 줄 “이번 달 수입 350만 원 ›”만(2026-11-23 바탕 기준), 기본 금액 버튼·‘+ 수입 입력하기’·기록은 W-20b 맨 위
async function openList(page: Page) {
  await page.getByRole('group', { name: '이번 달 수입' }).getByRole('button').click();
  await expect(page).toHaveURL(LIST);
}

test('기록 0건: 한 줄 3,500,000원 → W-20b 월 수입 3,500,000원 → 3,000,000원으로 고침 → 기록 1건, 첫 확인 뒤에도 1건', async ({
  page,
}) => {
  const { sv } = await open(page);
  const line = page.getByRole('group', { name: '이번 달 수입' });
  await expect(line).toContainText('3,500,000원');
  await openList(page);
  const hero = page.locator('.hg-fdhero');
  await expect(hero.locator('.hg-fdhero__amt')).toContainText('3,500,000원');
  await expect(page.getByText('+3,500,000원')).toBeVisible();
  await expect(page.getByText('자동', { exact: false }).first()).toBeVisible();
  expect(sv.moneyIns).toHaveLength(0); // 저장 전에는 기록 없음
  // 2026-12-17 사용자 결정 “수입 기록에서 내 월 수입은 고치기 가능하도록”: 월 수입 줄을 눌러 고친다
  await expect(hero.getByRole('button', { name: /월 수입 금액 고치기/ })).toHaveCount(0);
  await page.getByRole('button', { name: /^월 수입/ }).first().click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('월 수입 금액').fill('3000000');
  await sheet.getByRole('button', { name: '확인' }).click();
  await expect(hero.locator('.hg-fdhero__amt')).toContainText('3,000,000원');
  await expect(page.getByText('+3,000,000원')).toBeVisible();
  await expect(
    page.locator('.hg-listrow').filter({ hasText: '+3,000,000원' }).locator('.hg-avatar img'),
  ).toHaveAttribute('src', /avatar-cat-yellow/);
  expect(sv.moneyIns.filter((m) => m.source === 'payday_auto')).toHaveLength(1);
  expect(sv.moneyIns[0]).toMatchObject({ amount: 3_000_000, source: 'payday_auto' });
  // 첫 확인을 해도 한 줄, 금액 그대로
  await page.goto('/salary');
  await checkRow(page, '청약');
  await expect(page.getByRole('group', { name: '이번 달 수입' })).toContainText('3,000,000원');
  expect(sv.moneyIns.filter((m) => !m.deleted_at)).toHaveLength(1);
  expect(sv.moneyIns[0]?.amount).toBe(3_000_000);
});

test('수입 기록의 기본값 줄은 각 사람의 프로필을 표시한다', async ({ page }) => {
  await open(page, (db) => {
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
  });
  await openList(page);

  const avatar = (amount: string) =>
    page.locator('.hg-listrow').filter({ hasText: amount }).locator('.hg-avatar img');
  await expect(avatar('+3,500,000원')).toHaveAttribute('src', /avatar-cat-yellow/);
  await expect(avatar('+2,700,000원')).toHaveAttribute('src', /avatar-cat-black/);
  await page.getByRole('button', { name: '수입 추가하기' }).click();
  await page.getByLabel('얼마를 받았어요?').fill('1000000');
  await page.getByRole('button', { name: '상여' }).click();
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(LIST);
  await expect(avatar('+3,500,000원')).toHaveAttribute('src', /avatar-cat-yellow/);
  await expect(avatar('+2,700,000원')).toHaveAttribute('src', /avatar-cat-black/);
  await expect(page.locator('.hg-fdhero__amt')).toHaveText('7,200,000원');
});

test('손대지 않고 첫 확인 → 프로필 월 수입으로 자동 기록(그대로)', async ({ page }) => {
  const { sv } = await open(page);
  await checkRow(page, '청약');
  const line = page.getByRole('group', { name: '이번 달 수입' });
  await expect(line).toContainText('3,500,000원');
  expect(sv.moneyIns[0]).toMatchObject({ amount: 3_500_000, source: 'payday_auto' });
});

test('0원으로 저장하면 기록 없이 닫고 다시 안 물음', async ({ page }) => {
  const { sv } = await open(page);
  await openList(page);
  await page.getByRole('button', { name: /^월 수입/ }).first().click();
  await page.getByRole('dialog').getByLabel('월 수입 금액').fill('0');
  await page.getByRole('dialog').getByRole('button', { name: '확인' }).click();
  await expect(page.locator('.hg-fdhero__amt')).toContainText('0원');
  expect(sv.moneyIns).toHaveLength(0);
  await page.goto('/salary');
  await checkRow(page, '청약');
  await expect(page.getByText('청약').first()).toBeVisible();
  expect(sv.moneyIns).toHaveLength(0);
});

test('월 수입 0원 + 기록 없음: W-02 한 줄 값 0원, W-20b 큰 금액 0원 버튼(고칠 줄이 없을 때만), 기본값 줄 없음', async ({
  page,
}) => {
  await open(page, (db) => Object.assign(db.me, { monthly_income: 0 }));
  await expect(page.getByRole('group', { name: '이번 달 수입' })).toContainText('0원');
  await openList(page);
  await expect(page.locator('.hg-fdhero__amt')).toContainText('0원');
  await expect(
    page.locator('.hg-fdhero').getByRole('button', { name: /월 수입 금액 고치기/ }),
  ).toBeVisible();
  await expect(page.getByText(/^\+/)).toHaveCount(0);
});

test('확인 목록에 줄이 0개면 입금 카드를 숨긴다', async ({ page }) => {
  await open(page, (db) => {
    const list = db.checklists[0];
    if (list) list.pay_check_line = [];
  });
  await expect(page.getByText('확인할 항목이 없어요', { exact: true })).toBeVisible();
  await expect(page.getByRole('group', { name: '이번 달 수입' })).toHaveCount(0);
});
