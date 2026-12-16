import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { fillAmount, pickName } from './form';
import { emptyV22, type MemDb, mockOnboarding, mockV22Settings, seed } from './mocks';

// 월급 0원도 막지 않음(2026-11-19 사용자 결정): 온보딩에서 넣은 월급은 W-01 맨 위 ‘월급’ 줄에 그대로,
// 월급 0원(O-31에서 0원 입력, 2026-12-08)은 0원으로 보이고 둘 다 줄을 눌러 바로 고침. W-02는 막는 카드 없이, 홈 월급 상자는 평소 줄 둘.
// 찬우가 시작(각자, 미합류). 오늘 2026-10-07

const NOW = new Date('2026-10-07T10:00:00+09:00');
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const heading = (page: Page, name: string | RegExp) =>
  expect(page.getByRole('heading', { name })).toBeVisible();
const next = (page: Page) => page.getByRole('button', { name: '다음' }).click();
const radio = (page: Page, name: string | RegExp) => page.getByRole('radio', { name }).click();

/** 준비 끝 화면까지 온 사람이 첫 저축·투자는 나중에(온보딩을 마친 상태로 다른 화면을 엶) */
// 온보딩을 마친 것으로 두고, 2026-12-07 ADR 0013대로 상대가 합류한 상태로(아니면 게이트가 O-70으로 보낸다)
const finish = (db: MemDb) => {
  Object.assign(db.me, { onboarding_done_at: NOW.toISOString(), onboarding_step: 'O-55' });
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
};

// 합류 트리거를 실행하지 않는 E2E 상태에서도 보관함을 통해 첫 템플릿을 만든다.
async function openFirstTemplate(page: Page) {
  await page.goto('/salary/plan');
  await page.getByRole('button', { name: '+ 템플릿 추가' }).click();
  await page.getByRole('textbox', { name: '템플릿 이름' }).fill('기본 템플릿');
  await page.getByRole('button', { name: '만들기' }).click();
  await page.getByRole('button', { name: '기본 템플릿 열기' }).click();
  await heading(page, '기본 템플릿');
}

/** 이름 → 관계 → O-12b → O-31(날짜는 한 번만, 2026-12-10) */
async function toSalary(page: Page) {
  await page.goto('/');
  await heading(page, '내 이름이나 애칭을 알려 주세요');
  await page.getByLabel('내 이름이나 애칭을 알려 주세요').fill('찬우');
  await next(page);
  await radio(page, '결혼했어요');
  // 결혼했어요는 O-12b 결혼한 날만 묻고(2026-12-10) 여기서는 건너뜀
  await page.getByRole('button', { name: '나중에 입력할게요' }).click();
  await heading(page, '한 달 실수령액은 얼마예요?');
}

test('온보딩에서 넣은 월 수입은 W-01 월 수입 줄에 그대로, 줄을 누르면 수입 기록(2026-12-03)', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  const v = await mockV22Settings(page, db, NOW);
  await toSalary(page);
  await page.getByLabel('한 달 실수령액은 얼마예요?').fill('3500000');
  await next(page);
  await heading(page, '월 수입날은 며칠이에요?');
  await next(page);
  await page.getByRole('button', { name: '나중에 할게요' }).click(); // O-55에서 마침(2026-12-10 O-60 없앰)
  await expect(page).toHaveURL(/\/onboarding\/o-70$/);
  finish(db);

  await openFirstTemplate(page);
  await expect(page.locator('.hg-plansum__amt')).toHaveText('3,500,000원');
  const row = page.getByRole('button', { name: '수입 기록', exact: true });
  await expect(row).toBeVisible();
  await expect(page.getByText('월 수입 알려 주기')).toHaveCount(0);
  // 2026-12-14: 빈 템플릿이라 추천 지출 줄(월세 등)이 들어 있지 않다
  await expect(page.getByRole('region', { name: '지출', exact: true }).getByText('월세')).toHaveCount(0);
  await axe(page);
  // 2026-12-03 사용자 결정 “수입 기록에 있는 기능은 월급 › 버튼 눌렀을 때 들어가게”: 금액 시트가 아니라 W-20b로
  await row.click();
  await expect(page).toHaveURL(/\/salary\/money-in\/list$/);
  await expect(page.getByRole('heading', { name: '수입 기록' })).toBeVisible();
  void v;
});

test('월 수입 0원: W-01은 월 수입 0원 줄을 보여 주고 고칠 수 있고, W-02는 막는 카드 없이 안내 한 줄, 홈은 평소 줄', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  db.v22 = emptyV22();
  await mockV22Settings(page, db, NOW);
  await toSalary(page);
  await page.getByLabel('한 달 실수령액은 얼마예요?').fill('0');
  await page.getByRole('button', { name: '다음' }).click();
  await heading(page, /알려 드릴까요\?$/);
  await page.getByRole('button', { name: '나중에 할게요' }).click(); // O-55에서 마침(2026-12-10 O-60 없앰)
  await expect(page).toHaveURL(/\/onboarding\/o-70$/);
  finish(db);

  // W-02는 상태 문구만 표시하고 템플릿은 보관함에서 만든다.
  await page.goto('/salary');
  await heading(page, '이번 달 수입 체크');
  await expect(page.getByText('월 수입을 넣으면 월 수입 계획을 만들어 드려요')).toHaveCount(0);
  await expect(page.getByText('월 수입 알려 주기')).toHaveCount(0);
  await expect(page.getByText('확인할 항목이 없어요', { exact: true })).toBeVisible();
  await axe(page);
  await openFirstTemplate(page);

  // W-01: 0원 줄 + 빈 계획(월급 0원이라 추천 지출 줄도 없음, 추가 줄만)
  await expect(page.locator('.hg-plansum__amt')).toHaveText('0원');
  const row = page.getByRole('button', { name: '수입 기록', exact: true });
  await expect(row).toBeVisible();
  // 2026-11-19: 요약 카드 “월급 입력하기”. 2026-11-27 A안: 빈 카드는 칩 없이 추가 줄 한 줄씩
  await expect(page.getByRole('button', { name: '월 수입 입력하기' })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ 저축·투자 추가' })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ 지출 추가' })).toBeVisible();
  await expect(page.locator('.hg-plancard .hg-chip')).toHaveCount(0);
  await expect(page.getByText('월 수입을 넣으면 월 수입 계획을 만들어 드려요')).toHaveCount(0);
  await axe(page);

  // 홈: ‘월급 알려 주기’ 없이 평소 줄 두 개
  await page.goto('/');
  // 2026-12-15: 카드도 role=group이라 영역은 정확한 이름으로 집는다
  const box = page.getByRole('group', { name: '월 수입', exact: true });
  await expect(page.getByText('월 수입 알려 주기')).toHaveCount(0);
  await expect(box).toBeVisible();
  await expect(box.getByRole('group', { name: /^이번 달 체크/ })).toBeVisible();  // 2026-12-14 홈 카드 이름
  await expect(box.getByRole('group', { name: /^월 수입 계획 템플릿/ })).toContainText('미계획 0원');

  // 0원이면 요약의 ‘월급 입력하기’로 금액 시트(2026-12-03: 큰 금액 ‘월급 ›’은 수입 기록으로 가므로)
  await page.goto('/salary/plan/current');
  await page.getByRole('button', { name: '월 수입 입력하기' }).click();
  const sheet = page.getByRole('dialog', { name: '월 수입 금액' });
  await sheet.getByRole('textbox', { name: '월 수입 금액' }).fill('3000000');
  await expect(sheet.getByRole('radiogroup', { name: '월 수입날은 며칠이에요?' })).toBeVisible();
  // 월급날 고르기(A안): 25일 칩이 골라져 있고, 직접 입력한 범위 밖 숫자는 확인을 막음
  await expect(sheet.getByRole('radio', { name: '25일' })).toBeChecked();
  const custom = sheet.getByRole('textbox', { name: '다른 날 직접 입력하기' });
  await custom.fill('40');
  await expect(sheet.getByText('1~31 사이로 입력해 주세요')).toBeVisible();
  await expect(sheet.getByRole('button', { name: '확인' })).toBeDisabled();
  await custom.fill('17');
  await sheet.getByRole('button', { name: '확인' }).click();
  await expect(page.locator('.hg-plansum__amt')).toHaveText('3,000,000원');
  expect(db.me).toMatchObject({ monthly_income: 3_000_000, payday: 17 });
});

test('월 수입 계획 템플릿이 없으면 W-01은 보관함으로 보내고, W-11은 저장할 때 빈 템플릿을 먼저 만들어요(2026-12-07 ADR 0013)', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.me, { monthly_income: 3_500_000, payday: 25 });
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
  db.splits.length = 0;
  db.checklists.length = 0;
  db.v22 = emptyV22();

  // W-01(이번 달 템플릿)은 템플릿이 없으면 그 자리에서 만들지 않고 보관함(W-01t)으로 보낸다
  await page.goto('/salary/plan/current');
  await heading(page, '월 수입 계획 템플릿');
  await expect(page.getByRole('button', { name: '+ 템플릿 추가' })).toBeVisible();
  expect(db.splits.length).toBe(0);

  // W-11은 막지 않고, 여는 순간엔 만들지 않다가 저장할 때 빈 템플릿을 먼저 만든다
  await page.goto('/salary/items/new');
  await heading(page, '저축·투자 추가');
  expect(db.splits.length).toBe(0);
  await pickName(page, '적금', true);
  await fillAmount(page, '매달 얼마씩?', 100000);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect.poll(() => db.splits.length).toBe(1);
});

test('합쳐서: 사람마다 월 수입 줄, 내 줄만 고치고 상대 줄은 보기만(월 수입 0원이면 “{이름}님이 입력해요”)', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.space ?? {}, {
    couple_state: 'connected',
    partner_nickname: '예빈',
    joint_cycle_day: 25,
  });
  db.partner = {
    id: 'yebin',
    nickname: '예빈',
    side: 'bride',
    employment: 'regular',
    monthly_income: 0,
    payday: 10,
    payday_last: false,
    allowance: 0,
  };
  for (const sp of db.splits) sp.owner_user_id = null;
  for (const c of db.checklists) c.owner_user_id = null;
  await page.goto('/salary/plan/current');
  await heading(page, '기본 템플릿'); // 2026-12-03: 영수증 제목 = 템플릿 이름
  const mine = page.getByRole('button', { name: '찬우 월 수입 3,500,000원, 금액 고치기' });
  await expect(mine).toBeVisible();
  // 예빈 줄: 누를 수 없고 자물쇠 + 회색 보조
  await expect(page.getByRole('button', { name: /^예빈 월 수입/ })).toHaveCount(0);
  await expect(page.getByText('예빈님이 입력해요')).toBeVisible();
  await mine.click();
  await expect(page.getByRole('dialog', { name: '찬우 월 수입 금액' })).toBeVisible();
});
