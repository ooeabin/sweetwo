import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding } from './mocks';

// 자산 관리 ‘A안 한 장 목록’ + ‘그래프 먼저’(2026-11-30, docs/spec/23-assets.md F-01·F-02): 하위 탭 없이 순자산(평가금액)
// → 달마다 순자산 막대(보기만) → ‘자산’ 묶음(SectionHeader + 종류별 합계 줄) → ‘부채’ 묶음 → “또래 가구 중간값 보기 ›”. 종류 줄 → F-02 종류 목록.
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

test('F-01 폴더 홈: 순자산 → 막대 → 큰 폴더 카드 둘(자산/부채) → 이동 줄, 하위 탭 없음', async ({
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

  // 2026-12-20 ‘폴더 재구성’: 큰 폴더 카드 둘(자산/부채), side 합계 + 항목 수. 묶음별 줄은 F-02 안
  const assetFolder = page.getByRole('button', { name: '자산 폴더 열기' });
  const debtFolder = page.getByRole('button', { name: '부채 폴더 열기' });
  await expect(assetFolder.locator('.hg-folder__value')).toHaveText('208,800,000원');
  await expect(assetFolder.locator('.hg-folder__count')).toHaveText('항목 8개'); // 2+1+3+1+1
  await expect(debtFolder.locator('.hg-folder__value')).toHaveText('121,000,000원');
  await expect(debtFolder.locator('.hg-folder__count')).toHaveText('항목 2개');
  // F-01에는 묶음별 종류 줄도 ‘+ 추가’ 줄도 없음(폴더 안 ‘+ 파일 추가’로만)
  await expect(page.getByRole('button', { name: /^현금성|^투자|^부동산/ })).toHaveCount(0);
  await expect(page.locator('.hg-addrow')).toHaveCount(0);

  // 맨 위 순위 줄은 없애고 아래 이동 줄로
  await expect(page.getByRole('button', { name: '또래 가구 중간값 보기' })).toBeVisible();
  // 막대는 첫 화면 순자산 바로 아래(예전 F-01 막대 그대로, 최근 6달 + 이번 달 값), 보기만(F-01b 없음, 2026-11-30)
  const bars = nw.getByRole('img', { name: '달마다 순자산, 2026년 10월 87,800,000원' });
  await expect(bars).toHaveClass(/hg-mbars/);
  await expect(nw.getByRole('button', { name: /달마다 순자산/ })).toHaveCount(0);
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
  // 강약 기준: 폴더 카드 제목 15/700, 합계 17/700
  await expect(assetFolder.locator('.hg-folder__title')).toHaveText('자산');
  await expect(assetFolder.locator('.hg-folder__title')).toHaveCSS('font-size', '15px');
  await expect(assetFolder.locator('.hg-folder__value')).toHaveCSS('font-weight', '700');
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
  // 2026-11-30 ‘원금으로 보기’ 전환은 없앰(늘 평가금액)
  await expect(page.getByRole('button', { name: /원금으로 보기|평가금액으로 보기/ })).toHaveCount(
    0,
  );
});

test('폴더 카드 → F-02 폴더 열기(머리 = side 이름, 묶음 섹션들, 파트너 총액만 줄, ‹ = F-01)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets');
  await page.getByRole('button', { name: '자산 폴더 열기' }).click();
  await expect(page).toHaveURL(/\/assets\/items\?side=asset$/);
  // 머리 제목 = side 이름 “자산”(묶음 이름이 아님)
  await expect(page.getByRole('heading', { name: '자산', exact: true }).first()).toBeVisible();
  // 자산 side 안 모든 묶음을 섹션으로(현금성 → 예금·적금 → 투자 → 연금 → 부동산)
  await expect(page.locator('.hg-detail .hg-sechead__title')).toHaveText([
    '현금성',
    '예금·적금',
    '투자',
    '연금',
    '부동산',
  ]);
  const invest = page.getByRole('region', { name: '투자', exact: true });
  await expect(invest.locator('.hg-sechead')).toContainText('10,000,000원');
  await expect(invest.getByRole('button', { name: /내 주식/ })).toContainText('6,000,000원');
  await expect(invest.locator('.hg-listrow', { hasText: '예빈님 자산 2개' })).toContainText(
    '4,000,000원',
  );
  await expect(invest.locator('.hg-gainrow')).toContainText('안 판 수익');
  // 부채 묶음(주택·신용)은 자산 폴더에 없음
  await expect(page.getByRole('region', { name: '주택' })).toHaveCount(0);
  // 묶음마다 폴더 안 ‘+ 파일 추가’
  await expect(page.locator('.hg-addrow')).toHaveCount(5);
  await axe(page);
  await shot(page, 'ab3-after-group', ['narrow']);

  // 항목 → F-04, ‹ = 그 side 폴더 열기
  await invest.getByRole('button', { name: /내 주식/ }).click();
  await expect(page).toHaveURL(/\/assets\/i1$/);
  await page.getByRole('button', { name: '뒤로' }).locator('visible=true').first().click();
  await expect(page).toHaveURL(/\/assets\/items\?side=asset$/);
  // 투자 묶음의 ‘+ 파일 추가’는 그 묶음을 고른 채 F-03
  await invest.locator('.hg-addrow').click();
  await expect(page).toHaveURL(/\/assets\/new\?side=asset&grp=invest$/);
});

test('옛 F-01b 주소(/assets/trend)는 F-01로', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets/trend');
  await expect(page).toHaveURL(/\/assets$/);
  await expect(page.getByText('원금은 처음 넣은 금액이에요')).toHaveCount(0);
});

test('주소: ?side=로 폴더 열기, 옛 ?grp=는 그 묶음 side로 넘김, 없거나 모르면 F-01로', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // ?side=debt는 부채 폴더 열기(F-02, 2026-12-20부터 유효 주소)
  await page.goto('/assets/items?side=debt');
  await expect(page).toHaveURL(/\/assets\/items\?side=debt$/);
  await expect(page.getByRole('heading', { name: '부채', exact: true }).first()).toBeVisible();
  // 2026-12-20 ‘폴더 재구성’: 옛 ?grp=(캘린더 만기일 등)는 그 묶음이 속한 side의 ?side=로 넘김(빈 묶음이어도)
  await page.goto('/assets/items?grp=invest');
  await expect(page).toHaveURL(/\/assets\/items\?side=asset$/);
  await page.goto('/assets/items?grp=student');
  await expect(page).toHaveURL(/\/assets\/items\?side=debt$/);
  // side·grp 둘 다 없거나 모르면 F-01로
  for (const url of ['/assets/items', '/assets/items?grp=nope', '/assets/items?side=nope']) {
    await page.goto(url);
    await expect(page).toHaveURL(/\/assets$/);
  }
});

test('빈 상태는 안내 판(2026-12-03 사용자 결정): 제목 + 번호 3줄 + 예시 판 + 아래 주 버튼 ‘자산 입력하기’', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.assets.length = 0;
  db.partnerSums.length = 0;
  await page.goto('/assets');
  // 한 장 목록 뼈대(순자산·묶음·순위 줄)는 없고 W-02 빈 상태와 같은 안내 판
  await expect(page.getByRole('heading', { name: '우리 자산, 한 곳에서 보기' })).toBeVisible();
  await expect(page.locator('.hg-networth')).toHaveCount(0);
  await expect(page.getByRole('region', { name: '자산', exact: true })).toHaveCount(0);
  await expect(page.locator('.hg-guide__step-title')).toHaveText([
    '통장·투자·집을 입력해요',
    '대출도 같이 넣으면 순자산이 나와요',
    '달마다 얼마나 늘었는지 보여요',
  ]);
  const sample = page.locator('.hg-guide__sample');
  await expect(sample.locator('.hg-guide__sample-head')).toContainText('순자산');
  await expect(sample.locator('.hg-guide__sample-row')).toHaveCount(3);
  await axe(page);
  await shot(page, 'ab3-after-f01-empty', ['narrow']);
  // 아래 고정 주 버튼 → F-03(종류를 미리 고르지 않음)
  await page.getByRole('button', { name: '자산 입력하기' }).click();
  await expect(page).toHaveURL(/\/assets\/new$/);
});

test('한쪽만 입력하면 빈 쪽(부채) 폴더 카드는 항목 0개, 열면 ‘+ 파일 추가’ 한 줄', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db, false);
  await page.goto('/assets');
  // 2026-12-20 ‘폴더 재구성’: 부채 폴더 카드는 늘 보이고 빈 쪽은 합계 0원·항목 0개
  const debtFolder = page.getByRole('button', { name: '부채 폴더 열기' });
  await expect(debtFolder.locator('.hg-folder__count')).toHaveText('항목 0개');
  await debtFolder.click();
  await expect(page).toHaveURL(/\/assets\/items\?side=debt$/);
  // 빈 폴더: 묶음 섹션 없이 ‘+ 파일 추가’ 한 줄, 누르면 그 side 고른 F-03
  await expect(page.locator('.hg-detail .hg-sechead')).toHaveCount(0);
  await page.locator('.hg-addrow').click();
  await expect(page).toHaveURL(/\/assets\/new\?side=debt$/);
});

/** 좁은 창(375)에서 라이트·다크 두 장(SHOTS=1일 때만): /tmp/shots/{이름}-{light,dark}.png */
const shotBoth = async (page: Page, name: string) => {
  if (!shots || test.info().project.name !== 'narrow') return;
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `/tmp/shots/${name}-${scheme}.png`, fullPage: true });
  }
  await page.emulateMedia({ colorScheme: 'light' });
};

test('대분류 그림(2026-12-18, 2026-12-20 폴더 재구성): F-01 폴더 카드 그림, F-02 묶음 머리 제목 앞 20px, F-03 ‘더 보기’ 묶음 제목 앞 20px(칩은 글자만)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets');
  // 2026-12-20 ‘폴더 재구성’: F-01은 묶음별 줄이 없어 종류 그림 자리도 없음. 폴더 카드 둘은 폴더 그림 하나(hub-assets-folder)
  await expect(page.locator('.hg-listrow .hg-lead')).toHaveCount(0);
  const folderArts = page.locator('.hg-folder__art img');
  await expect(folderArts).toHaveCount(2);
  for (const img of await folderArts.all()) {
    await expect(img).toHaveAttribute('src', /hub-assets-folder/);
  }
  await axe(page);
  await shotBoth(page, 'asset-art-f01');

  // F-02: 그 side 안 묶음 섹션마다 제목 앞 20px 대분류 그림(항목 줄은 앞 칸 없이). 현금성 묶음 확인
  await page.goto('/assets/items?side=asset');
  const cashHead = page.getByRole('region', { name: '현금성' }).locator('.hg-sechead');
  const art = cashHead.locator('.hg-form__qart');
  await expect(art).toHaveAttribute('src', /asset-cash/);
  expect(Math.round((await art.boundingBox())?.width ?? 0)).toBe(20);
  await expect(page.locator('.hg-detail .hg-listrow .hg-lead')).toHaveCount(0);
  await axe(page);
  await shotBoth(page, 'asset-art-f02');

  // F-03: 칩은 글자만, ‘더 보기’로 펼친 묶음 제목 앞에 20px 대분류 그림(‘자주 쓰는 것’ 제목은 그림 없음)
  await page.goto('/assets/new');
  await expect(page.locator('.hg-chip__art')).toHaveCount(0);
  await page.getByRole('button', { name: '더 보기' }).click();
  const titles = page.locator('.hg-chipgroups__title');
  await expect(titles.first().locator('.hg-form__qart')).toHaveCount(0);
  const cash = page.locator('.hg-chipgroups__title', { hasText: '현금성' });
  await expect(cash.locator('.hg-form__qart')).toHaveAttribute('src', /asset-cash/);
  // 칩이 모두 ‘자주 쓰는 것’에 올라간 묶음(차: 자동차)은 묶음째 안 보임
  const estate = page.locator('.hg-chipgroups__title', { hasText: '부동산' });
  await expect(estate.locator('.hg-form__qart')).toHaveAttribute('src', /asset-realestate/);
  await expect(page.locator('.hg-chip__art')).toHaveCount(0);
  await axe(page);
  await shotBoth(page, 'asset-art-f03');
});
