import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { chanwoo, mockOnboarding, mockSaving, newSavingDb, seed } from './mocks';

// 수입 칩 그림 7장(2026-12-14, docs/design/assets/Illustrations.md ‘나중 과제’ 13번, core `INCOME_ART`):
// W-20 수입 입력하기 칩 안 20px(`hg-chip__art`, W-01e 지출 칩과 같은 자리). 장식이라 alt 빈 값.
// 어두운 물건 2장(서류 가방·노트북)만 다크 전용 파일(`{키}-dark`)이 있어 다크에서는 그 파일이 보임.

const NOW = new Date('2026-10-07T10:00:00+09:00');
/** 칩 이름(지금 앱 문구) → 그림 키. ‘프리랜스’와 ‘부업’은 같은 종류 work지만 그림이 따로 */
const CHIPS: [string, string][] = [
  ['월 수입', 'income-salary'],
  ['상여', 'income-bonus'],
  ['가족이 보태 줬어요', 'income-family'],
  ['프리랜스', 'income-freelance'],
  ['부업', 'income-side-job'],
  ['환급', 'income-refund'],
  ['직접 정하기', 'income-etc'],
];
const DARK = new Set(['income-salary', 'income-freelance']);

const isDark = (page: Page) =>
  page.evaluate(() => document.documentElement.getAttribute('data-theme') === 'dark');

test('W-20 수입 입력하기: 칩 7개 모두 칩 안 20px 그림, 다크 전용 파일, 칩 높이 그대로, axe', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await mockSaving(page, db, newSavingDb(), chanwoo.id);
  await page.goto('/salary/money-in');
  // 2026-12-30 승인 시안: 한 화면 입력(머리 제목 ‘수입 추가’ + 묶음 셋)
  await expect(page.getByRole('heading', { name: '수입 추가' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '얼마를 받았어요?' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '어떤 수입이에요?' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '받은 날' })).toBeVisible();
  await expect(page.getByRole('button', { name: '수입 기록', exact: true })).toHaveCount(0);
  const quick = page.getByRole('group', { name: '빠른 금액' });
  await expect(quick.getByRole('button')).toHaveText(['+1만', '+10만', '+50만', '+100만']);
  const addTen = quick.getByRole('button', { name: '+10만', exact: true });
  await addTen.click();
  await addTen.click();
  await expect(page.getByRole('textbox', { name: '얼마를 받았어요?' })).toHaveValue('200,000');
  const [amountBox, quickBox, amountReading] = await Promise.all([
    page.locator('.hg-form .hg-amountin .hg-amount').boundingBox(),
    quick.boundingBox(),
    page.locator('.hg-form .hg-amountin > .hg-help').boundingBox(),
  ]);
  if (!amountBox || !quickBox || !amountReading) throw new Error('금액 입력 묶음이 표시되지 않았어요');
  expect(quickBox.y - (amountBox.y + amountBox.height)).toBeCloseTo(8);
  expect(amountReading.y).toBeGreaterThanOrEqual(quickBox.y + quickBox.height);
  const dark = await isDark(page);
  const group = page.getByRole('group', { name: '어떤 수입이에요?' });
  await expect(group.locator('.hg-chip')).toHaveCount(CHIPS.length);
  for (const [name, key] of CHIPS) {
    const chip = group.getByRole('button', { name, exact: true });
    const slot = chip.locator('.hg-chip__art');
    await expect(slot).toBeVisible();
    const r = await slot.boundingBox();
    expect(Math.round(r?.width ?? 0)).toBe(20);
    expect(Math.round(r?.height ?? 0)).toBe(20);
    // 다크 전용 파일이 없으면 자리 자체가 img, 있으면 hg-illu 틀 안 두 장 중 보이는 한 장
    const self = (await slot.evaluate((el) => el.tagName)) === 'IMG';
    expect(self).toBe(!DARK.has(key));
    const img = self ? slot : slot.locator('img:visible');
    await expect(img).toHaveCount(1);
    const src = (await img.getAttribute('src')) ?? '';
    expect(src).toContain(key);
    expect(src.includes(`${key}-dark`)).toBe(dark && DARK.has(key));
    expect(await img.getAttribute('alt')).toBe('');
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
      .toBeGreaterThan(0);
    // 그림은 이름 왼쪽
    const box = await chip.boundingBox();
    expect((r?.x ?? 0) - (box?.x ?? 0)).toBeLessThan((box?.width ?? 0) / 2);
  }
  // 칩 높이는 그림이 들어와도 큰 칩 그대로(40, 터치 좁은 창은 누르는 칸 44)
  const h0 = (await group.locator('.hg-chip').first().boundingBox())?.height ?? 0;
  expect([40, 44]).toContain(Math.round(h0));
  // 고른 칩도 그림 그대로
  await group.getByRole('button', { name: '프리랜스', exact: true }).click();
  await expect(group.getByRole('button', { name: '프리랜스', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const res = await runAxe(page);
  expect(
    res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
});

// 2026-12-17 사용자 결정 ‘수입 직접 정하기’: 끝 칩(‘직접 정하기’)은 누르면 이름 시트가 뜨고,
// 이름을 정해야 ‘저장하기’가 켜지며 칩 글자도 정한 이름으로 바뀐다. 이름은 기록에 함께 저장된다
test('W-20 ‘직접 정하기’: 이름 시트로 이름을 받아야 저장되고 칩 글자가 그 이름이 됨', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const sv = newSavingDb();
  await mockSaving(page, db, sv, chanwoo.id);
  await page.goto('/salary/money-in');
  const group = page.getByRole('group', { name: '어떤 수입이에요?' });
  await page.getByRole('textbox', { name: '얼마를 받았어요?' }).fill('50,000');
  await group.getByRole('button', { name: '직접 정하기', exact: true }).click();
  // 이름 시트: 제목은 그 화면 질문 그대로
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('어떤 수입이에요?')).toBeVisible();
  await sheet.getByRole('textbox').fill('중고 거래');
  await sheet.getByRole('button', { name: '다음' }).click();
  await expect(group.getByRole('button', { name: '중고 거래', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const save = page.getByRole('button', { name: '저장하기', exact: true });
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page).toHaveURL(/\/salary(\/|$)/);
  expect(sv.moneyIns.filter((m) => m.kind === 'etc').map((m) => m.name)).toEqual(['중고 거래']);
});
