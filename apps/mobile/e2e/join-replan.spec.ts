import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { chanwoo, emptyV22, fakeJwt, type MemDb, mockOnboarding, SB, seed } from './mocks';
import { events } from './analytics';
import { pickYear } from './wheel';
import { fakeBridge } from './fake-bridge';

// 파트너 합류 v3(18 ‘파트너 합류 v3’, 2026-11-30 ADR 0011): P-03 이름 → P-05 월급(공개 고지 고정 한 줄) → P-05b 월급날
// → 합류(공동 월급 계획에 더함, 용돈 줄은 만들지 않음) → (P-09 모은 금액) → P-10 축하 → P-11 알림 종류 → 홈. P-04 형태 확인·P-05c 용돈 없음.
// 2026-11-11 P-03a 출생연도를 뺌: 합류한 사람도 출생연도는 자산 순위 F-08 ‘출생연도 알려 주기’ → S-11i에서.
// 이 테스트의 나(로그인 계정) = 합류하는 예빈, 시작한 사람 = 찬우(월급 계획 저금 항목 청약 44만, 내 집 마련 95만).
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');

const STARTER = 'starter-chanwoo';

/** 시작한 사람 찬우의 공동 월급 계획(월급 계획은 늘 둘이 하나). starterReady = 찬우가 온보딩을 마침 */
function joining(db: MemDb, starterReady = true) {
  seed(db);
  for (const sp of db.splits) {
    sp.owner_user_id = null;
    for (const l of sp.split_line as Record<string, unknown>[])
      if (l.user_id === chanwoo.id) l.user_id = STARTER;
  }
  for (const c of db.checklists) c.owner_user_id = null;
  if (!starterReady) db.splits.length = 0;
  Object.assign(db.me, {
    nickname: '예빈',
    onboarding_done_at: null,
    onboarding_step: 'P-03',
    monthly_income: null,
    payday: null,
    birth_year: null,
  });
  Object.assign(db.space ?? {}, {
    couple_state: 'not_joined',
    partner_nickname: '예빈',
    created_by: STARTER,
  });
  db.partner = {
    id: STARTER,
    nickname: '찬우',
    monthly_income: 3_500_000,
    payday: 25,
    payday_last: false,
  };
}

/** 진행 막대 칸: 넓은 창은 칸 수(aria-valuenow/max = 칸), 좁은 창은 %라 비율로 봄 */
async function expectStep(page: Page, done: number, total: number) {
  const bar = page.getByRole('progressbar');
  await expect
    .poll(async () => {
      const now = Number(await bar.getAttribute('aria-valuenow'));
      const max = Number(await bar.getAttribute('aria-valuemax'));
      return max ? now / max : -1;
    })
    .toBeCloseTo(done / total, 1);
}

async function answerBasics(page: Page) {
  await page.goto('/');
  await expect(page).toHaveURL(/\/join\/p-03$/);
  await expect(page.getByRole('heading', { name: '내 이름이나 애칭을 알려 주세요' })).toBeVisible();
  await expect(page.getByText('파트너에게도 이 이름으로 보여요')).toBeVisible();
  await axe(page);
  // 진행 막대 3칸 중 1칸(P-03a·P-04 뺌)
  await expectStep(page, 1, 3);
  await page.getByRole('button', { name: '다음' }).click();
  // 출생연도·형태 확인은 묻지 않음: 이름 다음은 P-05(2026-11-30)
  await expect(page).toHaveURL(/\/join\/p-05$/);
  await expect(page.getByRole('heading', { name: /몇 년생이에요/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '찬우님이 이렇게 골랐어요' })).toHaveCount(0);
}

/** 합류 축하(P-10): 흰 바탕 + 두 사람 아바타 + “찬우님과 연결됐어요”(2026-12-11) → P-11 알림 종류 */
async function celebrate(page: Page, help = '이제 월급과 저축·투자를 같이 봐요') {
  await expect(page).toHaveURL(/\/join\/p-10$/);
  await expect(page.getByRole('heading', { name: '찬우님과 연결됐어요!' })).toBeVisible();
  await expect(page.getByText(help)).toBeVisible();
  // 2026-12-11 사용자 결정: 축하 배경 그라데이션을 빼고 두 사람 아바타로 연결을 보여 준다
  await expect(page.locator('main.hg-celebrate-bg')).toHaveCount(0);
  await expect(page.locator('.hg-joined .hg-avatar')).toHaveCount(2);
  await axe(page);
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page.getByRole('heading', { name: '이런 알림을 보내 드려요' })).toBeVisible();
}

/** P-11 알림 종류: 보이는 줄(이름 → 켬)을 확인하고 ‘나중에 할게요’ → 홈 */
async function pushKinds(page: Page, rows: [string, boolean][]) {
  const list = page.getByRole('region', { name: '이런 알림을 보내 드려요' });
  await expect(list.getByRole('switch')).toHaveCount(rows.length);
  // 테두리 카드 없이 흰 바탕 줄(2026-11-25 구역 6)
  expect(await list.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('0px');
  for (const [name, on] of rows)
    await expect(list.getByRole('switch', { name })).toHaveAttribute('aria-checked', String(on));
  await axe(page);
  await page.getByRole('button', { name: '나중에 할게요' }).click();
  await expect(page).toHaveURL(/\/$/);
}

async function salary(page: Page) {
  await expect(page.getByRole('heading', { name: '한 달 실수령액은 얼마예요?' })).toBeVisible();
  await page.getByLabel('한 달 실수령액은 얼마예요?').fill('2700000');
  await page.getByRole('button', { name: '다음' }).click();
  // 월급날은 따로 P-05b(2026-11-03), 날짜 칸(2026-11-25 휠 대신) 25일에서 시작 → 10일
  await expect(page.getByRole('heading', { name: '월급날은 며칠이에요?' })).toBeVisible();
  const days = page.getByRole('radiogroup', { name: '월급날은 며칠이에요?' });
  await expect(days.getByRole('radio', { name: '25일' })).toBeChecked();
  await days.getByRole('radio', { name: '10일' }).click();
  await expect(days.getByRole('radio', { name: '10일' })).toBeChecked();
  await page.getByRole('button', { name: '다음' }).click();
}

test('합류: 월급(공개 고지 고정 한 줄) → 월급날 → 공동 월급 계획(용돈 줄 없음) → P-09 공동 저금에 더하기 → 축하 → 알림 종류 → 홈', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  joining(db);
  // 찬우가 만든 첫 공동 저금 ‘내 집 마련’에 더할 수 있음(18 ‘P-09 v3’)
  db.v22 = { ...emptyV22(), joinOffer: { bundle_id: null, goal_id: 'g-home', name: '내 집 마련' } };
  const ev = events(page);
  await answerBasics(page);
  await expect(page.getByRole('heading', { name: '한 달 실수령액은 얼마예요?' })).toBeVisible();
  await expect(page.getByText('월급은 파트너와 같이 봐요')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '바꾸기' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '월급 없이 합류할게요' })).toHaveCount(0);
  await expectStep(page, 2, 3);
  await axe(page);
  await salary(page);

  await expect(page).toHaveURL(/\/join\/p-09$/);
  await expect(
    page.getByRole('heading', { name: '지금까지 모은 금액을 알려 주세요' }),
  ).toBeVisible();
  await expect(
    page.getByText('찬우님과 같이 모으는 ‘내 집 마련’에 더해서 둘이 모은 금액을 바로 보여 드려요'),
  ).toBeVisible();
  await expect(page.getByText('이 금액은 처음 한 번만 넣어요', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '더하기' })).toBeDisabled();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('sweetwo.join-after')))
    .toBe(`${db.me.id}|p-09`);
  await axe(page);
  await page.getByLabel('지금까지 모은 금액').fill('4000000');
  await page.getByRole('button', { name: '더하기' }).click();
  await expect(page).toHaveURL(/\/join\/p-10$/);
  expect(db.v22?.calls.find((c) => c.fn === 'join_saving_start')?.body).toEqual({
    p_amount: 4_000_000,
  });
  await expect
    .poll(() => ev.find((e) => e.name === 'join_saved_answered')?.props)
    .toEqual({ entered: true, amount_band: '300-1000만', new_bundle: false });

  await celebrate(page);
  await pushKinds(page, [
    ['경조사가 다가올 때', true],
    ['월급날 확인할 게 있을 때', true],
    ['같이 모으기를 다 모았을 때', true],
    ['찬우님이 같이 쓰는 걸 바꿨을 때', true],
    ['진행 소식', true],
    ['매달 우리 둘 소식', true],
  ]);
  expect(await page.evaluate(() => localStorage.getItem('sweetwo.join-after'))).toBeNull();
  // 공동 월급 계획에 합류(넘긴 줄만 덮거나 더함). 예빈 용돈 줄은 만들지 않음(2026-12-01 사용자 결정, 예전 실수령 × 10%)
  const call = db.joinCalls.find((c) => c.fn === 'complete_join');
  const passed = call?.p_lines as { kind: string; user_id?: string; amount: number }[];
  expect(passed.some((l) => l.kind === 'allowance' && l.user_id === db.me.id)).toBe(false);
  const joint = db.splits.find((x) => x.owner_user_id === null);
  expect(joint?.split_line.some((l) => l.kind === 'allowance' && l.user_id === db.me.id)).toBe(
    false,
  );
  expect(db.rpc).not.toContain('request_mode_change');
  expect(db.me).toMatchObject({ birth_year: null, monthly_income: 2_700_000, payday: 10 });
  expect(db.space?.couple_state).toBe('connected');

  // 출생연도는 자산 순위(F-08)를 처음 열 때 물음: ‘출생연도 알려 주기’ → S-11i → F-08(시작한 사람과 같음).
  // 순위는 자산이 있어야 보여서 공동 통장 하나
  db.assets.push({
    id: 'join-a1',
    side: 'asset',
    grp: 'cash',
    kind: 'bank',
    name: '생활비 통장',
    amount: 30_000_000,
    owner: 'joint',
    owner_user_id: null,
    created_by: STARTER,
    principal: null,
    rate_estimated: false,
    maturity_date: null,
    monthly_payment: null,
    interest_rate: null,
    paid_count: null,
    pay_from: null,
    goal_id: null,
    estimated: false,
    visibility: 'all',
    status: 'held',
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-10-01T00:00:00Z',
    deleted_at: null,
  });
  await page.goto('/assets/rank');
  const ask = page.getByRole('button', { name: /출생연도 알려 주기/ });
  await expect(ask).toContainText('또래와 비교해 드려요');
  await ask.click();
  await expect(page).toHaveURL(/\/settings\/me\/birth-year\?from=rank$/);
  await expect(page.getByRole('heading', { name: '예빈님은 몇 년생이에요?' })).toBeVisible();
  await expect(page.getByRole('button', { name: '저장하기' })).toBeEnabled();
  await pickYear(page, '출생연도', 1995);
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(/\/assets\/rank$/);
  expect(db.me.birth_year).toBe(1995);
});

// 2026-12-08 사용자 결정: ‘지금은 월급이 없어요’ 글자 버튼은 없앰 — 0원을 입력한다
test('월급 0원: 0원으로 합류(P-05b 없이), 월급날 알림 없음', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  joining(db);
  await answerBasics(page);
  await expect(page.getByRole('button', { name: '지금은 월급이 없어요' })).toHaveCount(0);
  await page.getByLabel('한 달 실수령액은 얼마예요?').fill('0');
  await page.getByRole('button', { name: '다음' }).click();
  await celebrate(page);
  expect(db.joinCalls.map((c) => c.fn)).toEqual(['complete_join']);
  expect(db.me).toMatchObject({ monthly_income: 0, payday: null });
  await pushKinds(page, [
    ['경조사가 다가올 때', true],
    ['같이 모으기를 다 모았을 때', true],
    ['찬우님이 같이 쓰는 걸 바꿨을 때', true],
    ['진행 소식', true],
    ['매달 우리 둘 소식', true],
  ]);
});

test('예전 P-03a·P-04·P-05c에 멈춘 사람: 다시 열면 다음 화면(P-05, P-05c는 P-05b)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  joining(db);
  for (const [step, to] of [
    ['P-03A', 'p-05'],
    ['P-04', 'p-05'],
  ] as const) {
    db.me.onboarding_step = step;
    await page.goto('/');
    await expect(page).toHaveURL(new RegExp(`/join/${to}$`));
  }
  await expect(page.getByRole('heading', { name: '한 달 실수령액은 얼마예요?' })).toBeVisible();
  await expectStep(page, 2, 3);
  await page
    .getByRole('button', { name: /^(뒤로|이전)$/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/join\/p-03$/);
  await page.goto('/join/p-03a');
  await expect(page).toHaveURL(/\/join\/p-05$/);
  await page.goto('/join/p-04');
  await expect(page).toHaveURL(/\/join\/p-05$/);
  await page.goto('/join/p-05c');
  await expect(page).toHaveURL(/\/join\/p-05b$/);
});

test('시작한 사람이 아직 온보딩 중: 합류만 하고 홈 대기 + ‘알려 주기’(24시간에 1번), 월급 계획이 생기면 대기 없이 홈', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  joining(db, false);
  await answerBasics(page);
  await salary(page);
  await celebrate(page, '찬우님이 월급 계획을 만들면 알려 드릴게요');
  await page.getByRole('button', { name: '나중에 할게요' }).click();
  await expect(page.getByText('찬우님이 시작하고 있어요')).toBeVisible();
  expect(db.joinCalls.at(-1)).toMatchObject({ fn: 'complete_join' });
  expect(db.me.onboarding_step).toBe('P-WAIT');
  await page.getByRole('button', { name: '알려 주기' }).click();
  await expect(page.locator('.hg-toast', { hasText: '찬우님께 알렸어요' })).toBeVisible();
  await page.getByRole('button', { name: '알려 주기' }).click();
  await expect(page.locator('.hg-toast', { hasText: '내일 다시 알릴 수 있어요' })).toBeVisible();
  await axe(page);

  // 찬우가 월급 계획을 만들면 다음에 열 때 대기 없이 홈(18 v3, 예전 P-04 없음)
  seed(db);
  for (const sp of db.splits) sp.owner_user_id = null;
  Object.assign(db.me, { nickname: '예빈', onboarding_step: 'P-WAIT' });
  db.partner = {
    id: STARTER,
    nickname: '찬우',
    monthly_income: 3_500_000,
    payday: 25,
    payday_last: false,
  };
  Object.assign(db.space ?? {}, { created_by: STARTER });
  await page.reload();
  await expect.poll(() => db.me.onboarding_step).toBe('P-06');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText('찬우님이 시작하고 있어요')).toHaveCount(0);
});

test('P-02a 혼자 쓰던 기록 옮기기: 이미 시작한 기록 → 합류하기 → 내 정보만(자산 공개 범위) → 다음 → P-03', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.me, {
    nickname: '예빈',
    space_id: 'space-solo',
    monthly_income: 2_700_000,
    payday: 10,
    onboarding_done_at: '2026-10-01T00:00:00Z',
  });
  db.assets.push({
    id: 'a-y',
    space_id: 'space-solo',
    side: 'asset',
    grp: 'deposit',
    kind: 'saving',
    name: '예빈 적금',
    amount: 5_000_000,
    owner: 'person',
    owner_user_id: db.me.id,
    visibility: 'all',
    deleted_at: null,
  });
  await page.goto('/i/K7M2QX');
  await page.getByRole('button', { name: '좋아, 함께 해보자' }).click();
  await expect(page.getByRole('heading', { name: '이미 시작한 기록이 있어요' })).toBeVisible();
  await page.getByRole('button', { name: '합류하기' }).click();
  await expect(page.getByRole('heading', { name: '내 정보만 옮겨요' })).toBeVisible();
  await expect(page.getByText('월급날 10일')).toBeVisible();
  await expect(page.getByText('2,700,000원', { exact: true })).toBeVisible();
  // 공개 범위: 줄 오른쪽 ‘총액만 보여 주기’ → 시트에서 고름(2026-11-03)
  const row = page.getByRole('button', { name: /예빈 적금 5,000,000원/ });
  await expect(row).toContainText('총액만 보여 주기');
  await expect(page.getByText(/30일 동안 보관한 뒤 지워요/)).toBeVisible();
  // 테두리 카드 없이 흰 바탕 줄 + 묶음 사이 8px 띠(2026-11-25 구역 6)
  const lists = page.locator('.hg-q .hg-list');
  for (let i = 0; i < (await lists.count()); i++)
    expect(await lists.nth(i).evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('0px');
  const bandH = await page
    .locator('.hg-q > .hg-list + .hg-sechead')
    .evaluate((el) => getComputedStyle(el, '::before').height);
  expect(bandH).toBe('8px');
  await axe(page);
  await row.click();
  const sheet = page.getByRole('dialog', { name: '예빈 적금 공개 범위' });
  await sheet.getByRole('radio', { name: '모두 보여 주기' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(row).toContainText('모두 보여 주기');
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page).toHaveURL(/\/join\/p-03$/);
  expect(db.assets.find((a) => a.id === 'a-y')).toMatchObject({
    space_id: 'space-1',
    visibility: 'all',
  });
});

// 2026-11-11 QA 3구간 D1: 시작한 사람이 초대를 취소했거나 잡아 둔 24시간이 지나면 합류 화면 대신 안내
test('합류가 끝난 초대: 코드 다시 입력하기(뒤로 = 홈) / 내가 시작하기 → 온보딩', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  joining(db);
  db.joinEnded = true;
  await page.goto('/');
  await expect(page).toHaveURL(/\/join\/p-03$/);
  await expect(
    page.getByRole('heading', { name: '초대가 취소됐거나 기한이 지났어요' }),
  ).toBeVisible();
  await expect(page.getByText('받은 코드를 다시 넣거나, 내가 시작해서 초대할 수 있어요')).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: '코드 다시 입력하기' }).click();
  await expect(page).toHaveURL(/\/i$/);
  await expect(page.getByRole('heading', { name: '받은 초대 코드를 넣어 주세요' })).toBeVisible();
  await page.goto('/join/p-03');
  await page.getByRole('button', { name: '내가 시작하기' }).click();
  await expect(page).toHaveURL(/\/onboarding\/o-03$/);
  expect(db.me.onboarding_step).toBe('O-03');
});

test('P-05 큰 값은 O-31과 같은 확인 띠 한 번(S3-25)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  joining(db);
  db.me.onboarding_step = 'P-05';
  await page.goto('/');
  await expect(page).toHaveURL(/\/join\/p-05$/);
  await page.getByLabel('한 달 실수령액은 얼마예요?').fill('200000000');
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page.locator('.hg-banner--check')).toContainText('입력한 값이 맞나요?');
  await axe(page);
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page).toHaveURL(/\/join\/p-05b$/);
});

test('로그인된 사람의 합류 불가(A-07 7번): 코드 다시 입력하기 + 홈으로 가기(D4)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.route(`${SB}/rest/v1/rpc/invite_preview`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ inviter_nickname: '찬우', status: 'used' }]),
      headers: { 'Access-Control-Allow-Origin': '*' },
    }),
  );
  await page.goto('/i/K7M2QX');
  await expect(page.getByRole('heading', { name: '이미 합류가 끝난 초대예요' })).toBeVisible();
  await expect(page.getByRole('button', { name: '홈으로 가기' })).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: '코드 다시 입력하기' }).click();
  await expect(page).toHaveURL(/\/i$/);
  // 뒤로 = 홈(합류 불가 화면으로 돌아가지 않음, S3-28)
  await page
    .getByRole('button', { name: /^(뒤로|이전)$/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/$/);
});

// 2026-11-14 재테스트 R2: 로그인 전에 P-01을 한 번 열어 ‘로그인 안 됨’을 기억한 채 가입(A-05)을 마치고 돌아오면(?go=1)
// 옛 값으로 다시 A-02에 튀었음. 열 때마다 새로 확인해 바로 합류하고, 가입 도중 앱을 다시 열어도 초대로 이어 감
const freshJoiner = (db: MemDb) => {
  joining(db);
  Object.assign(db.me, { space_id: null, onboarding_step: null, nickname: null });
};
test('초대 코드로 가입: 로그인 전에 연 P-01 뒤 가입을 마치고 돌아오면 A-02로 튀지 않고 바로 합류(R2)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  freshJoiner(db);
  await fakeBridge(page, { signedIn: false });
  await page.goto('/i/K7M2QX');
  await expect(page.getByRole('heading', { name: '우리 이제 미래를 좀 도모해 볼까 해…' })).toBeVisible();
  await expect(page.getByText('찬우님이 보낸 초대예요')).toBeVisible();
  await page.getByRole('button', { name: '좋아, 함께 해보자' }).click();
  await expect(
    page.getByRole('heading', { name: '찬우님 공간에 합류할 계정을 골라요' }),
  ).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('sweetwo.pending-invite'))).toBe('K7M2QX');
  // 로그인·가입이 끝난 것처럼: 토큰을 주고 A-05가 하듯 앱 안에서 돌아갈 자리로
  await page.evaluate(() => {
    const w = window as unknown as {
      __fb: { token: string | null };
      __fbcb: { navigate: (x: [string, unknown]) => void };
    };
    w.__fb.token = 'e2e-access-token';
    w.__fbcb.navigate(['/i/K7M2QX?go=1', undefined]);
  });
  await expect(page).toHaveURL(/\/join\/p-03$/);
  expect(db.rpc).toContain('join_space');
  // 합류를 시작하면 이 기기에 남긴 초대는 지움
  expect(await page.evaluate(() => localStorage.getItem('sweetwo.pending-invite'))).toBeNull();
});

test('초대 코드로 가입 도중 앱을 다시 열면(돌아갈 자리 없음) 시작한 사람 질문이 아니라 합류로(R2)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  freshJoiner(db);
  await fakeBridge(page, { signedIn: true, pin: null });
  await page.addInitScript(() => localStorage.setItem('sweetwo.pending-invite', 'K7M2QX'));
  await page.goto('/');
  await expect(page).toHaveURL(/\/join\/p-03$/);
  await expect(page.getByRole('heading', { name: '내 이름이나 애칭을 알려 주세요' })).toBeVisible();
  expect(db.rpc).toContain('join_space');
});

test('합류를 마치고 P-09에서 앱을 닫았다 열면 A-06 권장보다 P-09부터, A-06은 P-11 뒤(r5 A1)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  joining(db);
  db.v22 = { ...emptyV22(), joinOffer: { bundle_id: null, goal_id: 'g-home', name: '내 집 마련' } };
  // 합류를 마친 예빈(월급 없이 합류)
  Object.assign(db.me, { onboarding_done_at: '2026-10-07T00:50:00Z', onboarding_step: 'P-06' });
  Object.assign(db.space ?? {}, { couple_state: 'connected' });
  await fakeBridge(page, { signedIn: true, pin: null });
  const id = db.me.id as string;
  await page.addInitScript(
    ([jwt, mark]) => {
      (window as unknown as { __fb: { token: string } }).__fb.token = jwt;
      if (!sessionStorage.getItem('e2e-marked')) {
        sessionStorage.setItem('e2e-marked', '1');
        localStorage.setItem('sweetwo.join-after', mark);
      }
    },
    [fakeJwt(id), `${id}|p-09`] as const,
  );
  await page.goto('/');
  await expect(page).toHaveURL(/\/join\/p-09$/);
  await expect(
    page.getByRole('heading', { name: '지금까지 모은 금액을 알려 주세요' }),
  ).toBeVisible();
  await expect(page.getByText('이 금액은 처음 한 번만 넣어요', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '나중에 할게요' }).click();
  await expect(page).toHaveURL(/\/join\/p-10$/);
  // 축하에서 다시 열어도 축하부터
  await page.reload();
  await expect(page).toHaveURL(/\/join\/p-10$/);
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page.getByRole('heading', { name: '이런 알림을 보내 드려요' })).toBeVisible();
  await page.getByRole('button', { name: '나중에 할게요' }).click();
  await expect(page).toHaveURL(/\/lock\/setup$/);
  await page.getByRole('button', { name: '나중에 할게요' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => localStorage.getItem('sweetwo.join-after'))).toBeNull();
});

// 구역 6(2026-11-25): 뺀 화면 /join/p-03a, /join/p-06은 화면을 그리지 않고 그 흐름의 다음 화면으로
test('/join/p-06(없앤 화면): 화면 없이 다음 화면 P-05', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  joining(db);
  db.me.onboarding_step = 'P-06';
  await page.goto('/join/p-06');
  await expect(page).toHaveURL(/\/join\/p-05$/);
  await expect(page.getByRole('heading', { name: '한 달 실수령액은 얼마예요?' })).toBeVisible();
  await expect(page.getByText('같이 쓰는 월급 계획이에요')).toHaveCount(0);
});

test('/join/p-06, /join/p-03a: 합류를 마친 계정은 홈으로', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.me, { onboarding_done_at: '2026-10-07T00:50:00Z', onboarding_step: 'P-06' });
  Object.assign(db.space ?? {}, { couple_state: 'connected' });
  await page.goto('/join/p-06');
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/join/p-03a');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText('같이 쓰는 월급 계획이에요')).toHaveCount(0);
});

// 구역 6(2026-11-25): A-07 이미 다른 파트너와 연결됨은 ‘홈으로 가기’ 하나(15 A-07 7번 예외)
test('A-07 이미 다른 파트너와 연결됨: 버튼은 ‘홈으로 가기’ 하나', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.route('**/rest/v1/rpc/join_space', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify('already_connected'),
      headers: { 'Access-Control-Allow-Origin': '*' },
    }),
  );
  await page.goto('/i/K7M2QX');
  await page.getByRole('button', { name: '좋아, 함께 해보자' }).click();
  await expect(
    page.getByRole('heading', { name: '이미 우리 둘 공간이 연결돼 있어요' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: '코드 다시 입력하기' })).toHaveCount(0);
  const buttons = page.locator('.hg-q button:not(.hg-back)');
  await expect(buttons).toHaveCount(1);
  await axe(page);
  await page.getByRole('button', { name: '홈으로 가기' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('P-05b 월급날: 펼친 날짜 칸(25일에서 시작), 10일을 고르고 다음', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  joining(db);
  db.me.onboarding_step = 'P-05B';
  Object.assign(db.me, { monthly_income: 2_700_000 });
  await page.goto('/join/p-05b');
  await expect(page.getByRole('heading', { name: '월급날은 며칠이에요?' })).toBeVisible();
  await expect(page.locator('.hg-wheel')).toHaveCount(0);
  const days = page.getByRole('radiogroup', { name: '월급날은 며칠이에요?' });
  await expect(days.getByRole('radio')).toHaveCount(6);
  await expect(days.getByRole('radio', { name: '25일' })).toBeChecked();
  await days.getByRole('radio', { name: '말일' }).click();
  await expect(days.getByRole('radio', { name: '말일' })).toBeChecked();
  await days.getByRole('radio', { name: '10일' }).click();
  // 직접 입력하기(A안): 칩이 풀리고, 범위 밖이면 오류 + 다음 꺼짐
  const custom = page.getByRole('textbox', { name: '다른 날 직접 입력하기' });
  await custom.fill('40');
  await expect(days.getByRole('radio', { name: '10일' })).not.toBeChecked();
  await expect(page.getByText('1~31 사이로 입력해 주세요')).toBeVisible();
  await expect(page.getByRole('button', { name: '다음' })).toBeDisabled();
  await custom.fill('30');
  await expect(page.getByText('그날이 없는 달은 말일로 계산해요')).toBeVisible();
  await days.getByRole('radio', { name: '10일' }).click();
  await expect(custom).toHaveValue('');
  await axe(page);
});
