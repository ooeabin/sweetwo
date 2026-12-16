import { test, expect, type Page } from '@playwright/test';
import { checkRow, doneRow } from './w02-row';
import {
  emptyV22,
  type MemDb,
  mockOnboarding,
  mockSaving,
  newSavingDb,
  type SavingDb,
  seed,
} from './mocks';

// W-02 이번 달 월급 체크 화면 순서(20 W-02 0번, 2026-11-19 확정 시안).
// 날짜 알약 → 큰 금액 → 보조 한 줄 → 칩 → 줄 목록 → 수입 카드(+ 수입 입력하기) → 수입 카드. 월급날 전은 “D-n, 5개” + 읽기 전용 줄.
const y = async (loc: ReturnType<Page['locator']>) => {
  const box = await loc.first().boundingBox();
  expect(box).not.toBeNull();
  return box?.y ?? 0;
};

async function open(page: Page, now: Date, prep?: (db: MemDb, sv: SavingDb) => void) {
  await page.clock.setFixedTime(now);
  const db = await mockOnboarding(page, { now });
  seed(db);
  db.v22 = emptyV22();
  const sv = newSavingDb();
  prep?.(db, sv);
  await mockSaving(page, db, sv, String(db.me.id));
  await page.goto('/salary');
  return db;
}

test('월 수입날 확인이 남은 달: 날짜 알약 → 큰 금액 → 칩 → 목록 → 입금 카드, 일괄 확인 버튼과 머리 링크·‘+ 추가’ 없음', async ({
  page,
}) => {
  await open(page, new Date('2026-10-07T10:00:00+09:00'));
  const pill = page.locator('.hg-datepill');
  await expect(pill).toHaveText('9월 25일 월 수입');
  const amt = page.locator('.hg-w02hero__amt');
  await expect(amt).toHaveText('3,500,000원');
  await expect(page.getByText('5개 중 0개 확인')).toHaveCount(0); // 2026-11-23 없앰
  const chips = page.getByRole('tablist', { name: '보기 고르기' });
  const first = page.locator('.hg-transfer').first();
  await expect(first).toBeVisible();
  const income = page.getByRole('group', { name: '이번 달 수입' });
  await expect(income).toBeVisible();
  await expect(income).toContainText('3,500,000원');
  await expect(page.getByRole('link', { name: '월 수입 계획 템플릿' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '지난 달 모아보기' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /추가/ })).toHaveCount(0);
  // 없앤 문구(2026-11-19)
  for (const t of [
    '계획한 3,500,000원 중',
    '09.25 ~ 10.24',
    '확인할 항목 5건',
    '월 수입날에 확인할 것',
    '자동으로 나가는 것',
  ])
    await expect(page.getByText(t)).toHaveCount(0);
  expect(await y(pill)).toBeLessThan(await y(amt));
  expect(await y(amt)).toBeLessThan(await y(chips));
  expect(await y(chips)).toBeLessThan(await y(first));
  expect(await y(first)).toBeLessThan(await y(income));
  await expect(page.locator('.hg-stickybar')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '모두 계획대로 됐어요' })).toHaveCount(0);
});

// 2026-12-14 ADR 0014(사용자 결정 “체크는 언제든 가능하게(월급 전날 X)”): 월 수입날 전에도 서버가
// 다가오는 사이클 목록을 미리 만들어 둬서, 그 줄을 지금 체크할 수 있다(예전 회색 ‘미리 보기’는 없앰)
test('첫 월 수입날 전: 미리 만든 목록을 그대로 보여 주고 지금 체크할 수 있음', async ({ page }) => {
  await open(page, new Date('2026-10-20T10:00:00+09:00'), (d) => {
    d.checklists.length = 0;
    if (d.v22) d.v22.noRetro = true;
    Object.assign(d.splits[0] ?? {}, { checklist_from: '2026-10-15' });
    Object.assign(d.me, { onboarding_done_at: '2026-10-15T00:00:00Z' });
  });
  const pill = page.locator('.hg-datepill');
  await expect(pill).toHaveText('10월 23일 월 수입');
  await expect(page.locator('.hg-w02hero__amt')).toHaveText('3,500,000원');
  // 회색 미리 보기 줄이 아니라 진짜 확인 목록(체크 칸이 있는 종이)
  await expect(page.locator('.hg-list--preview')).toHaveCount(0);
  await expect(page.locator('.hg-w02paper .hg-transfer')).toHaveCount(5);
  await expect(page.getByRole('tab', { name: /^남음 5$/ })).toBeVisible();
  // 체크는 늘 확인창을 거친다(ADR 0014 결정 3)
  await checkRow(page, '청약');
  await expect(doneRow(page, '청약')).toBeVisible();
  await expect(page.getByRole('tab', { name: /^남음 4$/ })).toBeVisible();
  const income = page.getByRole('group', { name: /수입$/ });
  await expect(income.getByRole('button')).toBeVisible();
});

test('입금 한 줄 기록 없음 상태: 월 수입 기본값 3,500,000원 ›, 누르면 W-20b에서 “+ 수입 추가하기” → W-20', async ({
  page,
}) => {
  await open(page, new Date('2026-10-07T10:00:00+09:00'));
  const income = page.getByRole('group', { name: '이번 달 수입' });
  await expect(income).toContainText('3,500,000원');
  await income.getByRole('button').click();
  await expect(page).toHaveURL(/\/salary\/money-in\/list$/);
  await page.getByRole('button', { name: /수입 추가하기/ }).click();
  await expect(page).toHaveURL(/\/salary\/money-in$/);
});

test('입금 한 줄 있음 상태: 합계 1,300,000원 ›, 누르면 W-20b에 기록(최근 것부터)', async ({
  page,
}) => {
  await open(page, new Date('2026-10-07T10:00:00+09:00'), (d, sv) => {
    const row = (id: string, amount: number, on: string, kind: string) => ({
      id,
      space_id: 'space-1',
      deleted_at: null,
      owner_user_id: d.me.id,
      received_on: on,
      amount,
      kind,
      created_at: `${on}T01:00:00Z`,
    });
    sv.moneyIns.push(
      row('in-0', 100_000, '2026-09-28', 'refund'),
      row('in-1', 1_000_000, '2026-09-30', 'bonus'),
      row('in-2', 200_000, '2026-10-02', 'work'),
    );
  });
  // W-02 줄은 기록 합만 보여 준다(월 수입은 기록 0건일 때만 fallback)
  const income = page.getByRole('group', { name: '이번 달 수입' });
  await expect(income).toContainText('1,300,000원');
  await income.getByRole('button').click();
  await expect(page).toHaveURL(/\/salary\/money-in\/list$/);
  // W-20b 합계는 아직 자동 기록되지 않은 월 수입(3,500,000) + 기록(1,300,000) = 4,800,000을 함께 보여 준다
  // (2026-12-16 사용자 결정, W-20b는 ‘각각 표시’라 W-02 한 줄 합계와 다를 수 있음)
  await expect(page.locator('.hg-fdhero__amt')).toContainText('4,800,000원');
  await expect(page.getByText('프리랜스·부업')).toBeVisible();
  await expect(page.getByText('+200,000원')).toBeVisible();
  await expect(page.getByText('+1,000,000원')).toBeVisible();
});
