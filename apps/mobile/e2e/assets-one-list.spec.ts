import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding } from './mocks';

// 자산 관리 ‘A안 한 장 목록’ + ‘그래프 먼저’(2026-11-30, docs/spec/23-assets.md F-01·F-01b·F-02): 하위 탭 없이 순자산(+ ‘원금으로 보기’ 글자 버튼)
// → 추이 선(누르면 F-01b) → ‘자산’ 묶음(머리 합계 17/700 + 종류별 합계 줄) → ‘부채’ 묶음 → “또래 가구 중간값 보기 ›”. 종류 줄 → F-02 종류 목록.
// SHOTS=1이면 /tmp/shots/ab3-after-*.png 캡처(좁은 창·라이트·다크)

const NOW = new Date('2026-10-07T10:00:00+09:00');
const shots = !!process.env.SHOTS;

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};

const asset = (o: Record<string, unknown>) => ({
  principal: null,
  rate_estimated: false,
  maturity_date: null,
  monthly_payment: null,
  interest_rate: null,
  paid_count: null,
  pay_from: null,
  goal_id: null,
  estimated: false,
  owner: 'person',
  visibility: 'all',
  status: 'held',
  created_at: '2026-09-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
  deleted_at: null,
  ...o,
});

function seed(db: MemDb, withDebt = true) {
  Object.assign(db.me, {
    nickname: '찬우',
    side: 'groom',
    employment: 'regular',
    monthly_income: 3_500_000,
    payday: 25,
    allowance: 500_000,
    onboarding_step: 'O-67',
    onboarding_done_at: '2026-08-20T01:00:00Z',
    space_id: 'space-1',
    asset_share_default: 'sum',
  });
  db.space = {
    id: 'space-1',
    created_by: db.me.id,
    couple_state: 'connected',
    partner_nickname: '예빈',
    marriage_status: 'married',
    partner_income: 2_700_000,
    partner_income_estimated: false,
    partner_income_unknown: false,
    fixed_total: 1_000_000,
    living_budget: 550_000,
    loan_repayment: 300_000,
    split_mode: 'custom',
    split_ratio: 60,
    split_deferred: false,
    account_mode: 'roles',
    base_day: null,
    base_day_last: false,
  };
  db.partner = {
    id: 'yebin',
    nickname: '예빈',
    side: 'bride',
    employment: 'regular',
    monthly_income: 2_700_000,
    payday: 10,
    payday_last: false,
    allowance: 500_000,
  };
  const me = String(db.me.id);
  const mine = { owner_user_id: me, created_by: me };
  db.assets.push(
    asset({
      id: 'h1',
      side: 'asset',
      grp: 'real_estate',
      kind: 'deposit_money',
      name: '전세 보증금',
      amount: 180_000_000,
      owner: 'joint',
      owner_user_id: null,
      created_by: me,
    }),
    asset({
      id: 'i1',
      side: 'asset',
      grp: 'invest',
      kind: 'stock_kr',
      name: '내 주식',
      amount: 6_000_000,
      principal: 5_000_000,
      ...mine,
    }),
    asset({
      id: 'd1',
      side: 'asset',
      grp: 'deposit',
      kind: 'saving',
      name: '여행 적금',
      amount: 9_600_000,
      ...mine,
    }),
    asset({
      id: 'p1',
      side: 'asset',
      grp: 'pension',
      kind: 'irp',
      name: 'IRP',
      amount: 6_200_000,
      ...mine,
    }),
    asset({
      id: 'c1',
      side: 'asset',
      grp: 'cash',
      kind: 'bank',
      name: '생활비 통장',
      amount: 2_000_000,
      ...mine,
    }),
    // 내 ‘숨기기’도 내 합계에 더함(H3)
    asset({
      id: 'c2',
      side: 'asset',
      grp: 'cash',
      kind: 'bank',
      name: '비상금',
      amount: 1_000_000,
      visibility: 'private',
      ...mine,
    }),
  );
  // 파트너 ‘총액만’ 투자 2개 4,000,000원(줄 개수·합계에 더함)
  db.partnerSums.push({
    side: 'asset',
    grp: 'invest',
    n: 2,
    total: 4_000_000,
    principal_total: 3_000_000,
  });
  if (withDebt)
    db.assets.push(
      asset({
        id: 'l1',
        side: 'debt',
        grp: 'housing_loan',
        kind: 'jeonse_loan',
        name: '전세 대출',
        amount: 120_000_000,
        owner: 'joint',
        owner_user_id: null,
        created_by: me,
      }),
      asset({
        id: 'l2',
        side: 'debt',
        grp: 'credit',
        kind: 'credit_loan',
        name: '신용대출',
        amount: 1_000_000,
        ...mine,
      }),
    );
  db.netWorth.push(
    { month: '2026-05-01', net: 70_000_000, expected: 72_000_000 },
    { month: '2026-06-01', net: 72_000_000, expected: 74_000_000 },
    { month: '2026-07-01', net: 74_000_000, expected: 76_500_000 },
    { month: '2026-08-01', net: 77_000_000, expected: 79_000_000 },
    { month: '2026-09-01', net: 79_000_000, expected: 81_000_000 },
  );
}

const shot = async (page: Page, name: string, projects: string[]) => {
  if (!shots || !projects.includes(test.info().project.name)) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `/tmp/shots/${name}.png`, fullPage: true });
};

test('F-01 한 장 목록: 순자산 → 두 칸 → 종류별 합계 묶음 → 이동 줄, 하위 탭 없음', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets');

  // 하위 탭(요약/자산/부채)은 없앰
  await expect(page.getByRole('tablist')).toHaveCount(0);
  // 순자산 = 자산(180 + 6 + 4 + 9.6 + 6.2 + 3 = 208.8백만) − 부채(121백만) = 87.8백만, 지난달 81백만 → 6.8백만 늘었어요
  const nw = page.getByRole('region', { name: '순자산', exact: true });
  await expect(nw).toContainText('87,800,000원');
  await expect(nw).toContainText('지난달보다 6,800,000원 늘었어요');
  await expect(
    page.getByRole('region', { name: '자산', exact: true }).locator('.hg-sechead__count'),
  ).toHaveText('208,800,000원');
  await expect(
    page.getByRole('region', { name: '부채', exact: true }).locator('.hg-sechead__count'),
  ).toHaveText('121,000,000원');

  // ‘자산’ 묶음: 머리 합계 + 종류 줄(이름 + 개수 + 금액 ›), 묶음 순서(현금성 → 예금·적금 → 투자 → 연금 → 부동산)
  const assets = page.getByRole('region', { name: '자산', exact: true });
  await expect(assets.locator('.hg-sechead')).toContainText('208,800,000원');
  await expect(assets.locator('.hg-listrow')).toHaveText([
    /현금성2개3,000,000원/,
    /예금·적금1개9,600,000원/,
    /투자3개10,000,000원/,
    /연금1개6,200,000원/,
    /부동산1개180,000,000원/,
  ]);
  await expect(assets.getByRole('button', { name: '자산 추가' })).toBeVisible();
  const debts = page.getByRole('region', { name: '부채', exact: true });
  await expect(debts.locator('.hg-listrow')).toHaveText([
    /주택1개120,000,000원/,
    /신용1개1,000,000원/,
  ]);
  await expect(debts.getByRole('button', { name: '부채 추가' })).toBeVisible();

  // 맨 위 순위 줄은 없애고 아래 이동 줄로. 달마다 순자산 막대는 F-01b로
  await expect(page.getByRole('button', { name: '또래 가구 중간값 보기' })).toBeVisible();
  // 막대는 첫 화면 순자산 바로 아래(예전 F-01 막대 그대로, 최근 6달 + 이번 달 값), 그림 전체가 버튼 → F-01b. 이동 줄 ‘달마다 순자산 보기’는 없음
  const bars = nw.getByRole('button', { name: '달마다 순자산 보기, 2026년 10월 87,800,000원' });
  await expect(bars).toHaveClass(/hg-mbars/);
  await expect(bars.locator('.hg-mbars__col small')).toHaveText([
    '5월',
    '6월',
    '7월',
    '8월',
    '9월',
    '10월',
  ]);
  await expect(bars.locator('.hg-mbars__col.is-now')).toContainText('8,780만');
  await expect(page.locator('.hg-listrow--nav', { hasText: '달마다 순자산' })).toHaveCount(0);
  // 강약 기준: 종류 줄은 ListRow 기본(이름 17/400 + 보조 13 개수 + 금액 17/700), 묶음 머리 합계 13/400
  const cash = assets.getByRole('button', { name: /^현금성/ });
  await expect(cash.locator('.hg-listrow__label')).toHaveCSS('font-size', '17px');
  await expect(cash.locator('.hg-listrow__label')).toHaveCSS('font-weight', '400');
  await expect(cash.locator('.hg-listrow__sub')).toHaveText('2개');
  await expect(cash.locator('.hg-listrow__value')).toHaveCSS('font-weight', '700');
  await expect(assets.locator('.hg-sechead__title')).toHaveCSS('font-size', '15px');
  await expect(assets.locator('.hg-sechead__count')).toHaveCSS('font-size', '13px');
  await expect(assets.locator('.hg-sechead__count')).toHaveCSS('font-weight', '400');
  await expect(page.locator('.hg-nwsplit')).toHaveCount(0);
  // 맨 아래는 띠 + 또래 가구 중간값 한 줄, 스위치 없음
  await expect(page.getByRole('switch')).toHaveCount(0);
  await axe(page);
  await shot(page, 'ab3-after-f01', ['narrow']);
  if (shots && test.info().project.name === 'narrow') {
    // 다크 캡처는 좁은 창 그대로(휴대폰 화면)
    await page.emulateMedia({ colorScheme: 'dark' });
    await shot(page, 'ab3-after-f01-dark', ['narrow']);
    await page.emulateMedia({ colorScheme: 'light' });
  }

  // 원금으로 보기: 큰 숫자만 원금 기준(87.8 − 1 − 1 = 85.8백만, 지난달 원금 79백만)
  await page.getByRole('button', { name: '원금으로 보기', exact: true }).click();
  await expect(page.getByRole('button', { name: '평가금액으로 보기', exact: true })).toBeVisible();
  await expect(nw).toContainText('85,800,000원');
  await expect(nw).toContainText('지난달보다 6,800,000원 늘었어요');
});

test('종류 줄 → F-02 종류 목록(머리 = 종류 이름, 파트너 총액만 줄, 정렬, ‹ = F-01)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets');
  await page
    .getByRole('region', { name: '자산', exact: true })
    .getByRole('button', { name: /^투자/ })
    .click();
  await expect(page).toHaveURL(/\/assets\/items\?grp=invest$/);
  await expect(page.getByRole('heading', { name: '투자' }).first()).toBeVisible();
  const list = page.getByRole('region', { name: '투자', exact: true });
  await expect(list.locator('.hg-sechead')).toContainText('10,000,000원');
  await expect(list.getByRole('button', { name: /내 주식/ })).toContainText('6,000,000원');
  await expect(list.locator('.hg-listrow', { hasText: '예빈님 자산 2개' })).toContainText(
    '4,000,000원',
  );
  await expect(list.locator('.hg-gainrow')).toContainText('안 판 수익');
  await expect(page.getByRole('button', { name: /현금성|부동산/ })).toHaveCount(0);
  await axe(page);
  await shot(page, 'ab3-after-group', ['narrow']);

  // 항목 → F-04, ‹ = 그 종류 목록
  await list.getByRole('button', { name: /내 주식/ }).click();
  await expect(page).toHaveURL(/\/assets\/i1$/);
  await page.getByRole('button', { name: '뒤로' }).locator('visible=true').first().click();
  await expect(page).toHaveURL(/\/assets\/items\?grp=invest$/);
  // 끝 ‘+ 자산 추가’는 그 종류를 고른 채 F-03
  await page.locator('.hg-addrow').click();
  await expect(page).toHaveURL(/\/assets\/new\?side=asset&grp=invest$/);
});

test('그래프를 누르면 F-01b(막대 최근 6달 + 원금 도움말), 원금으로 보기 상태를 이어 받음', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets');
  await page.getByRole('button', { name: /^달마다 순자산 보기/ }).click();
  await expect(page).toHaveURL(/\/assets\/trend$/);
  await expect(page.getByRole('heading', { name: '달마다 순자산' }).first()).toBeVisible();
  const bars = page.getByRole('img', { name: '달마다 순자산, 2026년 10월 87,800,000원' });
  await expect(bars.locator('.hg-mbars__col small')).toHaveText([
    '5월',
    '6월',
    '7월',
    '8월',
    '9월',
    '10월',
  ]);
  await expect(
    page.getByText('원금은 처음 넣은 금액이에요. 투자와 부동산도 넣은 금액으로 셈해요'),
  ).toBeVisible();
  await axe(page);
  await shot(page, 'ab3-after-trend', ['narrow']);

  await page.getByRole('button', { name: '뒤로' }).locator('visible=true').first().click();
  await expect(page).toHaveURL(/\/assets$/);
  await page.getByRole('button', { name: '원금으로 보기', exact: true }).click();
  await page.getByRole('button', { name: /^달마다 순자산 보기/ }).click();
  await expect(
    page.getByRole('img', { name: '달마다 순자산, 2026년 10월 85,800,000원' }),
  ).toBeVisible();
});

test('옛 주소(하위 탭 ?side=, grp 없음, 모르는 종류)는 F-01로', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  for (const url of ['/assets/items', '/assets/items?side=debt', '/assets/items?grp=nope']) {
    await page.goto(url);
    await expect(page).toHaveURL(/\/assets$/);
  }
  // 빈 종류(항목도 파트너 합계도 없음)도 F-01로
  await page.goto('/assets/items?grp=student');
  await expect(page).toHaveURL(/\/assets$/);
});

test('빈 상태도 같은 뼈대: 순자산 0원 + 0원 두 칸, 묶음은 머리 + ‘+ … 추가’ 한 줄(W-01 빈 묶음 A안과 같은 방식)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.assets.length = 0;
  db.partnerSums.length = 0;
  await page.goto('/assets');
  const nw = page.getByRole('region', { name: '순자산', exact: true });
  await expect(nw.locator('.hg-networth__value')).toHaveText('0원');
  await expect(nw.locator('.hg-networth__delta')).toHaveCount(0);
  // 기록이 없으면 그래프·전환 버튼 없음, 묶음 머리 합계도 숨김
  await expect(nw.locator('.hg-mbars')).toHaveCount(0);
  for (const [name, add] of [
    ['자산', '자산 추가'],
    ['부채', '부채 추가'],
  ] as const) {
    const sec = page.getByRole('region', { name, exact: true });
    await expect(sec.locator('.hg-sechead__count')).toHaveCount(0);
    await expect(sec.locator('.hg-listrow')).toHaveCount(0);
    await expect(sec.getByRole('button')).toHaveText([add]);
  }
  await expect(page.getByRole('button', { name: '또래 가구 중간값 보기' })).toBeVisible();
  // 기록이 없으면 달마다 순자산·원금으로 보기는 없음
  await expect(page.getByRole('button', { name: /^달마다 순자산 보기/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '원금으로 보기', exact: true })).toHaveCount(0);
  await axe(page);
  await shot(page, 'ab3-after-f01-empty', ['narrow']);
  await page
    .getByRole('region', { name: '자산', exact: true })
    .getByRole('button', { name: '자산 추가' })
    .click();
  await expect(page).toHaveURL(/\/assets\/new\?side=asset$/);
});

test('한쪽만 입력하면 그 쪽은 합계 줄, 빈 쪽(부채)은 머리 + ‘부채 추가’ 한 줄', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db, false);
  await page.goto('/assets');
  const debts = page.getByRole('region', { name: '부채', exact: true });
  await expect(debts.locator('.hg-sechead__count')).toHaveCount(0);
  await expect(debts.locator('.hg-listrow')).toHaveCount(0);
  await debts.getByRole('button', { name: '부채 추가' }).click();
  await expect(page).toHaveURL(/\/assets\/new\?side=debt$/);
});
