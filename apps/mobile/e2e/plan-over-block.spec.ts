import { test, expect, type Page } from '@playwright/test';
import { fillAmount } from './form';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding, mockV22Settings, seed } from './mocks';
import { planSaveNow } from './plan-menu';

// 월급 넘김 입력 막기(2026-11-26 사용자 결정, 06 3-3): 줄 금액 입력이 미계획 금액을 0 아래로 만들면(늘린 변경·새 줄) 주 버튼을 막고
// “월급보다 n 많아요”(금액만 빨강) + ‘월급 고치기’. 줄이는 변경·월급 고치기는 막지 않음.
// 시드: 찬우 3,500,000원, 줄 청약 44만·내 집 마련 95만·고정지출 88만·식비(생활비 묶음) 88만·용돈 35만 → 미계획 0원.
const NOW = new Date('2026-10-07T10:00:00+09:00');
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
async function open(page: Page) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  return db;
}
const living = (db: MemDb) =>
  db.splits[0]?.split_line.find((l) => l.kind === 'custom' && l.name === '식비');
const danger = (page: Page) =>
  page.evaluate(() => {
    const d = document.createElement('i');
    d.style.color = 'var(--danger)';
    document.body.append(d);
    const c = getComputedStyle(d).color;
    d.remove();
    return c;
  });

// 2026-12-29 사용자 결정: 기존 항목 금액 시트에는 ‘월 수입 고치기’ 버튼이 없다(초과 안내와 ‘확인’ 막기만).
// 월 수입 금액 시트는 `?income=1`(W-11·W-10 길)로 열어 ‘막지 않음’을 그대로 확인한다
test('W-01 금액 시트: 늘려서 넘으면 ‘확인’ 막힘 + 금액만 빨강 + ‘월 수입 고치기’ 버튼 없음, 월 수입 금액 시트는 막지 않음', async ({
  page,
}) => {
  const db = await open(page);
  await mockV22Settings(page, db, NOW); // 월급 바꾸기(schedule_salary_change)
  await page.goto('/salary/plan/current');
  await page.getByRole('button', { name: '식비 880,000원' }).click();
  const sheet = page.getByRole('dialog', { name: '식비 금액' });
  await sheet.getByRole('textbox', { name: '식비 금액' }).fill('1180000');
  await expect(sheet.getByText('월 수입보다 300,000원 많아요')).toBeVisible();
  const amt = sheet.locator('.hg-help .hg-over');
  await expect(amt).toHaveText('300,000원');
  expect(await amt.evaluate((el) => getComputedStyle(el).color)).toBe(await danger(page));
  const rest = await amt.locator('..').evaluate((el) => getComputedStyle(el).color);
  expect(rest).not.toBe(await danger(page));
  await expect(sheet.getByRole('button', { name: '확인' })).toBeDisabled();
  // 넘은 상태에서도 ‘월 수입 고치기’ 버튼은 없다(2026-12-29)
  await expect(sheet.getByRole('button', { name: '월 수입 고치기' })).toHaveCount(0);
  await axe(page);
  // 0 이상으로 돌리면 안내가 사라지고 ‘확인’ 켜짐(2026-12-04 사용자 결정으로 “미계획 금액 n” 줄은 없앰)
  await sheet.getByRole('textbox', { name: '식비 금액' }).fill('780000');
  await expect(sheet.getByText(/^미계획 금액/)).toHaveCount(0);
  await expect(sheet.getByText('월 수입보다')).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: '월 수입 고치기' })).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: '확인' })).toBeEnabled();
  // 시트를 닫고 월 수입 금액 시트는 `?income=1`로 연다(W-11·W-10 ‘월 수입 고치기’가 오는 길)
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await page.goto('/salary/plan/current?income=1');
  const income = page.getByRole('dialog', { name: '월 수입 금액' });
  await expect(income).toBeVisible();
  await income.getByRole('textbox', { name: '월 수입 금액' }).fill('4600000');
  await expect(income.getByText(/^미계획 금액/)).toHaveCount(0);
  // 월급을 줄여 계획이 넘어도 막지 않음(시트 보조 글만 “계획이 월급보다 n 많아요”)
  await income.getByRole('textbox', { name: '월 수입 금액' }).fill('3000000');
  await expect(income.getByText('계획이 월 수입보다 500,000원 많아요')).toBeVisible();
  await expect(income.getByRole('button', { name: '확인' })).toBeEnabled();
  await income.getByRole('button', { name: '확인' }).click();
  await expect(page.getByText('월 수입을 바꿨어요')).toBeVisible();
  // 입력 없이 넘은 상태: 요약 범례 미계획 줄이 “월 수입 초과 500,000원”(2026-12-29 A안, 경고 문장 없음)
  await expect(page.locator('.hg-plansum__legend li.is-short')).toHaveText('월 수입 초과500,000원');
  await expect(page.locator('.hg-plansum__title')).toHaveCount(0);
  // 이미 넘친 상태에서 줄이는 변경은 아직 넘어도 막지 않음
  await page.getByRole('button', { name: '식비 880,000원' }).click();
  await sheet.getByRole('textbox', { name: '식비 금액' }).fill('680000');
  await expect(sheet.getByText('월 수입보다 300,000원 많아요')).toBeVisible();
  await expect(sheet.getByRole('button', { name: '확인' })).toBeEnabled();
  await sheet.getByRole('button', { name: '확인' }).click();
  await expect(sheet).toHaveCount(0);
  // 2026-12-16 ‘템플릿 저장 로직’: 시트 확인은 초안까지, 서버는 머리 ‘저장하기’에서
  await planSaveNow(page);
  expect(living(db)?.amount).toBe(680_000);
});

// 2026-12-07 사용자 결정: 0원 줄은 만들 수 없다(예전 ‘0원 줄은 추가 가능’ 예외가 없어짐)
test('지출 추가(W-01e): 새 줄이 월 수입을 넘으면 ‘추가하기’ 막힘, 0원도 막힘', async ({
  page,
}) => {
  await open(page);
  await page.goto('/salary/plan/current');
  await page.getByRole('button', { name: '+ 지출 추가' }).click();
  await expect(page.getByRole('heading', { name: '지출 추가', level: 1 })).toBeVisible();
  await page
    .getByRole('group', { name: '지출 이름' })
    .getByRole('button', { name: '관리비' })
    .click();
  await fillAmount(page, '매달 얼마씩?', 100000);
  await expect(page.getByText('월 수입보다 100,000원 많아요')).toBeVisible();
  const add = page.getByRole('button', { name: '추가하기' });
  await expect(add).toBeDisabled();
  await expect(page.getByRole('button', { name: '월 수입 고치기' })).toBeVisible();
  await axe(page);
  await fillAmount(page, '매달 얼마씩?', 0);
  await expect(page.getByText('0원보다 큰 금액을 넣어 주세요')).toBeVisible();
  await expect(add).toBeDisabled();
});

test('W-11 매달 금액이 넘으면 ‘추가하기’ 막힘, ‘월 수입 고치기’ → W-01 월 수입 금액 시트', async ({
  page,
}) => {
  await open(page);
  await page.goto('/salary/items/new?from=split');
  await page.getByRole('button', { name: '적금', exact: true }).click();
  await fillAmount(page, '매달 얼마씩?', 300000);
  await expect(page.getByText('월 수입보다 300,000원 많아요')).toBeVisible();
  await expect(page.locator('.hg-over')).toHaveText('300,000원');
  await expect(page.getByRole('button', { name: '추가하기' })).toBeDisabled();
  await axe(page);
  await page.getByRole('button', { name: '월 수입 고치기' }).click();
  await expect(page).toHaveURL(/\/salary\/plan\/[^/?#]+$/);
  await expect(page.getByRole('dialog', { name: '월 수입 금액' })).toBeVisible();
});

test('홈 H-15 ‘월 수입 계획’ 줄: 넘으면 “월 수입보다 500,000원 많아요”(금액만 빨강, 2026-11-26)', async ({
  page,
}) => {
  const db = await open(page);
  Object.assign(db.me, { monthly_income: 3_000_000 });
  await page.goto('/');
  const row = page.locator('.hg-inccard', { hasText: '월 수입 계획' });
  await expect(row.locator('.hg-inccard__val')).toHaveText('월 수입보다 500,000원 많아요');
  const amt = row.locator('.hg-over');
  await expect(amt).toHaveText('500,000원');
  expect(await amt.evaluate((el) => getComputedStyle(el).color)).toBe(await danger(page));
  const rest = await row.locator('.hg-inccard__val').evaluate((el) => getComputedStyle(el).color);
  expect(rest).not.toBe(await danger(page));
  await expect(row).toHaveAttribute('aria-label', '월 수입 계획, 월 수입보다 500,000원 많아요');
  await axe(page);
});
