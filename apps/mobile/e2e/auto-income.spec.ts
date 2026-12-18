import { test, expect, type Page } from '@playwright/test';
import { emptyV22, mockOnboarding, mockSaving, newSavingDb, seed } from './mocks';
import { checkRow } from './w02-row';

// 월급날 확인 → 월급 자동 수입 기록(07 4장, 20 W-02 6번·W-20b, 2026-11-20).
// 첫 확인 → 수입 카드에 “월급 +350만 원 자동”, W-20b에서 지우기 → 다시 확인해도 안 생김
async function open(page: Page) {
  const now = new Date('2026-10-07T10:00:00+09:00');
  await page.clock.setFixedTime(now);
  const db = await mockOnboarding(page, { now });
  seed(db);
  db.v22 = emptyV22();
  const sv = newSavingDb();
  await mockSaving(page, db, sv, String(db.me.id));
  await page.goto('/salary');
  return { db, sv };
}

test('첫 확인 → 입금 카드에 “월 수입 +3,500,000원 자동”, 그 줄은 지울 수 없음(2026-12-17)', async ({
  page,
}) => {
  const { sv } = await open(page);
  // 2026-12-18 사용자 결정 “이번 달 수입 영역도 제거”: W-02에는 수입 줄이 없다
  await expect(page.getByRole('group', { name: '이번 달 수입' })).toHaveCount(0);
  // 줄 하나를 확인하면 월급이 수입으로 들어온다(기록은 W-20b에서 본다)
  await checkRow(page, '청약');
  expect(sv.moneyIns.filter((m) => m.source === 'payday_auto')).toHaveLength(1);
  // 다른 줄을 더 확인해도 한 줄 그대로
  await checkRow(page, '내 집 마련');
  await expect(page.getByRole('tab', { name: /^완료 2$/ })).toBeVisible();
  expect(sv.moneyIns.filter((m) => m.source === 'payday_auto')).toHaveLength(1);
  // W-20b: 서버가 만든 ‘월 수입’ 줄은 ⋯에 ‘고치기’만(2026-12-17 사용자 결정 “월 수입은 지우기가 되면 안 되는데”)
  await page.goto('/salary/money-in/list');
  await expect(page).toHaveURL(/\/salary\/money-in\/list/);
  // 화면에 남은 Toast도 ‘, 자동…’을 가질 수 있어 첫 줄만 본다
  await expect(page.getByText(/, 자동/).first()).toBeVisible();
  await page.getByRole('button', { name: '3,500,000원 기록 메뉴' }).click();
  await expect(page.getByRole('menuitem', { name: '고치기' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: '지우기' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // 같은 사이클에서 다른 줄을 확인해도 기록은 한 줄 그대로
  await page.goto('/salary');
  await checkRow(page, '식비');
  await expect(page.getByRole('tab', { name: /^완료 3$/ })).toBeVisible();
  expect(sv.moneyIns.filter((m) => !m.deleted_at)).toHaveLength(1);
});
