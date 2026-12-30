import { test, expect, type Locator, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding } from './mocks';

// 자산 관리 폴더 홈(docs/spec/23-assets.md F-01·F-02, 2026-12-22 ‘순자산 영역 없앰’): 하위 탭 없이
// 누구 것 칩 → 자산·부채 머리글(쪽 합계)과 묶음 폴더 타일(한 줄에 셋). 폴더 → F-02 그 묶음.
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

test('F-01 폴더 홈: 자산·부채 머리글과 묶음 폴더 타일, 하위 탭 없음(순자산·막대 없음)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-12-22 사용자 결정 ‘전체 탭은 목록’: 폴더 타일은 사람 칩(내 것·파트너)에서 본다
  await page.goto('/assets');

  // 하위 탭(요약/자산/부채)은 없앰
  await expect(page.getByRole('tablist')).toHaveCount(0);
  // 2026-12-22 사용자 결정 “순자산 보여 주는 영역은 빼자, 자산과 부채 각각 액수만”: 순자산 금액·지난달 줄·막대 없음
  await expect(page.getByRole('region', { name: '순자산', exact: true })).toHaveCount(0);
  await expect(page.locator('.hg-mbars')).toHaveCount(0);

  // 2026-12-21 사용자 결정 ‘묶음 폴더 + 자산/부채 머리글’: 폴더 = 묶음(예금·적금, 부동산…), 자산/부채는 머리글
  const assetBlock = page.getByRole('region', { name: '자산', exact: true });
  const debtBlock = page.getByRole('region', { name: '부채', exact: true });
  // 내 것 칩: 내 명의 + 공동(파트너 ‘총액만’ 합계는 빠진다)
  await expect(assetBlock.locator('.hg-sechead__count')).toHaveText('204,800,000원');
  await expect(debtBlock.locator('.hg-sechead__count')).toHaveText('121,000,000원');
  const realEstate = page.getByRole('button', { name: '부동산 폴더 열기' });
  await expect(realEstate.locator('.hg-folder__value')).toHaveText('180,000,000원');
  // 쪽마다 ‘+ 파일 추가’ 한 줄
  await expect(assetBlock.getByRole('button', { name: '자산 추가' })).toBeVisible();
  await expect(debtBlock.getByRole('button', { name: '부채 추가' })).toBeVisible();

  // 2026-12-21 사용자 결정: 순위 줄은 이 화면에서 없앴다(홈 티저 H-17로만 간다)
  await expect(page.getByRole('button', { name: '우리 자산 비교하기' })).toHaveCount(0);
  await expect(page.getByText('달마다 순자산')).toHaveCount(0);
  // 2026-12-21 폴더 타일: 이름 15/700 + 그 아래 합계 13 slate
  await expect(realEstate.locator('.hg-folder__title')).toHaveText('부동산');
  await expect(realEstate.locator('.hg-folder__title')).toHaveCSS('font-size', '15px');
  await expect(realEstate.locator('.hg-folder__value')).toHaveCSS('font-size', '13px');
  // 2026-12-29 사용자 확정 ‘폴더 간격 및 추가 버튼 정렬’(폴더 보기만): 쪽 묶음 안쪽 여백 0, 머리글 높이 32(글자 15·13 그대로),
  // 그리드 행 12·열 4, 타일 위아래 8·좌우 0, 추가 타일도 같은 안쪽 여백·위 맞춤, 이름 → 합계 4, 긴 금액은 칸 안에
  await expect(assetBlock).toHaveCSS('padding', '0px');
  const assetHead = assetBlock.locator('.hg-sechead');
  await expect(assetHead).toHaveCSS('min-height', '32px');
  await expect(assetHead.locator('.hg-sechead__title')).toHaveCSS('font-size', '15px');
  await expect(assetHead.locator('.hg-sechead__count')).toHaveCSS('font-size', '13px');
  const folders = assetBlock.locator('.hg-folders');
  await expect(folders).toHaveCSS('row-gap', '12px');
  await expect(folders).toHaveCSS('column-gap', '4px');
  await expect(realEstate).toHaveCSS('padding', '8px 0px');
  const addTile = assetBlock.getByRole('button', { name: '자산 추가' });
  await expect(addTile).toHaveCSS('padding', '8px 0px');
  // 위 맞춤은 계산값(Chrome은 justify-content를 flow-start로 돌려줌) 대신 실제 위치로: 추가 타일 그림과 같은 행 직전 폴더 그림의 y가 같다
  const addArt = await addTile.locator('.hg-addrow__art').boundingBox();
  const prevArt = await assetBlock
    .locator('.hg-folder:has(+ .hg-folderadd) .hg-folder__art')
    .boundingBox();
  expect(addArt).not.toBeNull();
  expect(prevArt).not.toBeNull();
  expect(Math.abs((addArt?.y ?? 0) - (prevArt?.y ?? 0))).toBeLessThan(1);
  await expect(addTile.locator('span').last()).toHaveCSS('font-size', '15px');
  await expect(realEstate.locator('.hg-folder__text')).toHaveCSS('row-gap', '4px');
  const valueFits = await realEstate
    .locator('.hg-folder__value')
    .evaluate((el) => el.scrollWidth <= (el.closest('.hg-folder') as HTMLElement).clientWidth);
  expect(valueFits).toBe(true);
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

test('묶음 폴더 → F-02 폴더 열기(머리 = 묶음 이름, 그 묶음 파일들, ‹ = F-01)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets');
  // 2026-12-21 사용자 결정 ‘묶음 폴더’: 폴더 하나 = 묶음 하나, 머리 제목도 묶음 이름
  await page.getByRole('button', { name: /투자 폴더 열기/ }).click();
  await expect(page).toHaveURL(/\/assets\/items\?grp=invest(&who=me)?$/);
  // 사람 거르기 없이 폴더 전체(내 것 칩으로 들어가면 내 파일만 보인다)
  await page.goto('/assets/items?grp=invest');
  await expect(page.getByRole('heading', { name: '투자', exact: true }).first()).toBeVisible();
  // 2026-12-21 사용자 결정 “제목이 헤더 제목과 반복됨”: 폴더 하나를 열면 묶음 머리를 두지 않는다
  await expect(page.locator('.hg-detail .hg-sechead__title')).toHaveCount(0);
  const invest = page.getByRole('region', { name: '투자', exact: true });
  // 폴더 합계는 타일 위 한 줄(2026-12-21)
  await expect(page.locator('.hg-sechead__count')).toHaveText('10,000,000원');
  await expect(invest.getByRole('button', { name: /내 주식/ })).toContainText('6,000,000원');
  // 2026-12-30 ‘없앤 개념 정리’: 파트너 ‘총액만’ 합계 줄은 없다(공개 범위 기능을 없앤 뒤 남아 있던 잔재)
  await expect(invest.locator('.hg-listrow', { hasText: '예빈님 자산' })).toHaveCount(0);
  await expect(invest.locator('.hg-gainrow')).toContainText('안 판 수익');
  // 2026-12-21 사용자 결정 “파일 내에서 구분”: 파일 그림 위에 누구 것인지 작은 프로필 사진
  await expect(invest.locator('.hg-file__who img').first()).toBeVisible();
  // 다른 묶음은 이 폴더에 없음
  await expect(page.getByRole('region', { name: '현금성' })).toHaveCount(0);
  await expect(page.locator('.hg-addrow')).toHaveCount(1);
  await axe(page);
  await shot(page, 'ab3-after-group', ['narrow']);

  // 2026-12-22 사용자 결정 “이미 입력된 파일 클릭했을 때도 화면 넘어가지 않고 바텀 시트로”:
  // 파일을 누르면 상세로 가지 않고 금액 시트가 뜬다
  // 2026-12-22 사용자 결정 ‘추가·빼기 로직’: 먼저 더할지 뺄지 묻고, 고른 금액을 지금 금액에 더하거나 뺀다
  await invest.getByRole('button', { name: /내 주식/ }).click();
  const pick = page.getByRole('dialog', { name: '내 주식' });
  await expect(pick).toContainText('6,000,000원');
  // 2026-12-22 사용자 결정 ‘늘었어요 / 줄었어요’
  await pick.getByRole('button', { name: '늘었어요' }).click();
  const addStep = page.getByRole('dialog', { name: '얼마나 늘었어요?' });
  await addStep.getByRole('textbox', { name: '얼마나 늘었어요?' }).fill('500000');
  // 2026-12-29 사용자 결정 ‘변경 후 잔액 줄’: 키패드 아래 “6,000,000원 → 6,500,000원” 대신 칩 아래 한 줄(이름표 + 바뀐 뒤 금액)
  await expect(addStep.getByText('6,000,000원 → 6,500,000원')).toHaveCount(0);
  const next = addStep.locator('.hg-filesheet__next');
  await expect(next.locator('.hg-filesheet__nextlabel')).toHaveText('변경 후 잔액');
  await expect(next.locator('.hg-filesheet__nextvalue')).toHaveText('6,500,000원');
  await addStep.getByRole('button', { name: '저장하기' }).click();
  await expect.poll(() => db.assets.find((a) => a.id === 'i1')?.amount).toBe(6_500_000);
  await expect(page).toHaveURL(/\/assets\/items\?grp=invest$/);
  // 2026-12-22 사용자 결정: 폴더 안 ‘+ 파일 추가’는 그 폴더의 종류를 바텀 시트로 고른다
  await invest.locator('.hg-addrow').click();
  const add = page.getByRole('dialog', { name: '어떤 파일을 추가할까요?' });
  await expect(add).toBeVisible();
  // 이미 있는 종류(주식)는 칩에서 빠지고, ‘직접 입력’은 늘 남는다
  await expect(add.getByRole('button', { name: '주식', exact: true })).toHaveCount(0);
  await expect(add.getByRole('button', { name: '직접 입력', exact: true })).toBeVisible();
  await add.getByRole('button', { name: '펀드', exact: true }).click();
  // 2026-12-22 사용자 결정 ‘화면 넘기지 말고’: 같은 시트에서 금액까지 받고 그 자리에서 파일이 생긴다
  // 2026-12-29 사용자 결정: 금액 단계 시트 제목은 고른 칩 이름 + ‘ 금액’
  const amountStep = page.getByRole('dialog', { name: '펀드 금액' });
  await expect(page.getByRole('dialog', { name: '얼마 입력할까요?' })).toHaveCount(0);
  await amountStep.getByRole('textbox', { name: '금액' }).fill('2500000');
  await amountStep.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(/\/assets\/items\?grp=invest(&who=me)?$/);
  await expect.poll(() => db.assets.at(-1)?.name).toBe('펀드');
  expect(db.assets.at(-1)).toMatchObject({
    grp: 'invest',
    kind: 'fund',
    name: '펀드',
    amount: 2_500_000,
  });

  // 2026-12-29 사용자 결정: 직접 입력은 입력한 이름(앞뒤 공백 뺀)이 제목이 되고,
  // 금액 단계에서 ‘이전’으로 이름만 고쳐 다시 ‘다음’하면 금액은 그대로 남는다
  await invest.locator('.hg-addrow').click();
  const add2 = page.getByRole('dialog', { name: '어떤 파일을 추가할까요?' });
  await add2.getByRole('button', { name: '직접 입력', exact: true }).click();
  const nameStep = page.getByRole('dialog', { name: '이름을 정해주세요' });
  await nameStep.getByRole('textbox', { name: '이름' }).fill('  여행 펀드 ');
  await nameStep.getByRole('button', { name: '다음' }).click();
  const customAmount = page.getByRole('dialog', { name: '여행 펀드 금액' });
  await customAmount.getByRole('textbox', { name: '금액' }).fill('700000');
  await customAmount.getByRole('button', { name: '이전' }).click();
  await nameStep.getByRole('textbox', { name: '이름' }).fill('여행 준비 펀드');
  // Enter로 넘어가도 같은 결과
  await nameStep.getByRole('textbox', { name: '이름' }).press('Enter');
  const renamedAmount = page.getByRole('dialog', { name: '여행 준비 펀드 금액' });
  await expect(renamedAmount.getByRole('textbox', { name: '금액' })).toHaveValue(/700,?000/);
  // 종류 고르기까지 돌아가 다른 종류를 고르면 앞 금액이 새지 않는다
  await renamedAmount.getByRole('button', { name: '이전' }).click();
  await nameStep.getByRole('button', { name: '이전' }).click();
  await add2.getByRole('button', { name: '직접 입력', exact: true }).click();
  await expect(nameStep.getByRole('textbox', { name: '이름' })).toHaveValue('');
  await nameStep.getByRole('textbox', { name: '이름' }).fill('여행 준비 펀드');
  await nameStep.getByRole('button', { name: '다음' }).click();
  await expect(renamedAmount.getByRole('textbox', { name: '금액' })).toHaveValue('');
  await renamedAmount.getByRole('textbox', { name: '금액' }).fill('700000');
  await renamedAmount.getByRole('button', { name: '저장하기' }).click();
  await expect.poll(() => db.assets.at(-1)?.name).toBe('여행 준비 펀드');
  expect(db.assets.at(-1)).toMatchObject({ grp: 'invest', kind: 'other', amount: 700_000 });
});

test('옛 F-01b 주소(/assets/trend)는 F-01로', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets/trend');
  await expect(page).toHaveURL(/\/assets$/);
  await expect(page.getByText('원금은 처음 넣은 금액이에요')).toHaveCount(0);
});

test('주소: ?grp=는 그 묶음 폴더, ?side=는 그 쪽 전체, 없거나 모르면 F-01로', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // ?side=debt는 부채 폴더 열기(F-02, 2026-12-20부터 유효 주소)
  await page.goto('/assets/items?side=debt');
  await expect(page).toHaveURL(/\/assets\/items\?side=debt$/);
  await expect(page.getByRole('heading', { name: '부채', exact: true }).first()).toBeVisible();
  // 2026-12-21 ‘묶음 폴더’: ?grp=는 그 묶음 폴더 하나(머리 제목도 묶음 이름)
  await page.goto('/assets/items?grp=invest');
  await expect(page).toHaveURL(/\/assets\/items\?grp=invest$/);
  await expect(page.getByRole('heading', { name: '투자', exact: true }).first()).toBeVisible();
  await page.goto('/assets/items?grp=student');
  await expect(page.getByRole('heading', { name: '학자금', exact: true }).first()).toBeVisible();
  // side·grp 둘 다 없거나 모르면 F-01로
  for (const url of ['/assets/items', '/assets/items?grp=nope', '/assets/items?side=nope']) {
    await page.goto(url);
    await expect(page).toHaveURL(/\/assets$/);
  }
});

test('빈 상태도 폴더 홈(2026-12-21 사용자 결정 “폴더 화면이 제일 먼저 보이게”)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.assets.length = 0;
  db.partnerSums.length = 0;
  await page.goto('/assets');
  // 안내 판(GuideEmpty)은 없애고 폴더 홈을 그대로 — 자산·부채 머리글(합계 0원) + 추가 칸
  await expect(page.getByRole('heading', { name: '우리 자산, 한 곳에서 보기' })).toHaveCount(0);
  await expect(page.locator('.hg-guide__step-title')).toHaveCount(0);
  await expect(
    page.getByRole('region', { name: '자산', exact: true }).locator('.hg-sechead__count'),
  ).toHaveText('0원');
  // 2026-12-21 ‘묶음 폴더’: 항목이 없으면 폴더도 없고, 쪽마다 ‘+ 파일 추가’만 남는다
  await expect(page.locator('.hg-folder')).toHaveCount(0);
  await expect(page.getByRole('region', { name: '자산', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: '부채', exact: true })).toBeVisible();
  // 2026-12-22 사용자 결정으로 순자산 금액·달마다 막대는 화면에서 없앴다
  await expect(page.locator('.hg-mbars')).toHaveCount(0);
  await axe(page);
  await shot(page, 'ab3-after-f01-empty', ['narrow']);
  // 2026-12-22 사용자 결정 ‘폴더만 추가’: 누르면 바텀 시트로 어떤 폴더를 추가할지만 묻는다
  await page
    .getByRole('region', { name: '자산', exact: true })
    .getByRole('button', { name: '자산 추가' })
    .click();
  const sheet = page.getByRole('dialog', { name: '어떤 폴더를 추가할까요?' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: '현금성', exact: true }).click();
  // 2026-12-22 ‘확인 버튼을 두어서 칩 클릭하자마자 넘어가지 않게’ + 2026-12-23 ‘내부 항목을 빠짐없이,
  // 서술형 말고, 간략하게, 칩과 구분되게’: 점 + 글자 목록으로만 빠짐없이(현금성 6개: 종류 5 + 직접 입력)
  await expect(sheet.locator('.hg-foldpeek__item')).toHaveCount(6);
  await expect(sheet.locator('.hg-foldpeek')).toContainText('입출금 통장');
  await sheet.getByRole('button', { name: '확인' }).click();
  // 폴더가 생기고 바로 그 폴더 안으로(2026-12-28 사용자 결정 ‘폴더 내부로 이동’)
  await expect(page).toHaveURL(/\/assets\/items\?grp=cash&who=me$/);
  await page.getByRole('button', { name: '뒤로' }).locator('visible=true').first().click();
  await expect(page).toHaveURL(/\/assets$/);
  const made = page.getByRole('button', { name: '현금성 폴더 열기, 파일 0개' });
  await expect(made.locator('.hg-folder__value')).toHaveText('0원');
  await expect(made.locator('.hg-folder__n')).toHaveCount(0);
  // 파일은 폴더에 들어가서 넣는다
  await made.click();
  await expect(page).toHaveURL(/\/assets\/items\?grp=cash(&who=me)?$/);
  await page.getByRole('button', { name: '파일 추가' }).click();
  const fileAdd = page.getByRole('dialog', { name: '어떤 파일을 추가할까요?' });
  await fileAdd.getByRole('button', { name: '입출금 통장', exact: true }).click();
  const amountStep2 = page.getByRole('dialog', { name: '입출금 통장 금액' });
  await amountStep2.getByRole('textbox', { name: '금액' }).fill('1000000');
  await amountStep2.getByRole('button', { name: '저장하기' }).click();
  await expect.poll(() => db.assets.length).toBe(1);
  expect(db.assets.at(-1)).toMatchObject({
    grp: 'cash',
    kind: 'bank',
    name: '입출금 통장',
    amount: 1_000_000,
    visibility: 'all',
  });
});

test('한쪽만 입력하면 빈 쪽(부채)은 폴더 없이 ‘+ 파일 추가’ 한 줄', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db, false);
  await page.goto('/assets');
  // 2026-12-21 ‘묶음 폴더’: 빈 쪽은 머리글 + ‘+ 파일 추가’만(폴더 없음)
  const debt = page.getByRole('region', { name: '부채', exact: true });
  await expect(debt.locator('.hg-folder')).toHaveCount(0);
  await expect(debt.locator('.hg-sechead__count')).toHaveText('0원');
  await debt.getByRole('button', { name: '부채 추가' }).click();
  // 2026-12-22 ‘폴더만 추가’: 부채 쪽 시트에는 부채 묶음만 나온다
  const sheet = page.getByRole('dialog', { name: '어떤 폴더를 추가할까요?' });
  await expect(sheet.getByRole('button', { name: '주택', exact: true })).toBeVisible();
  await expect(sheet.getByRole('button', { name: '현금성', exact: true })).toHaveCount(0);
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

test('대분류 그림: F-01 폴더 카드 그림, F-02 묶음 머리 제목 앞 20px', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets');
  // 2026-12-21 사용자 결정 “묶음 그림 두지 말고 진짜 폴더들이 있는 것처럼”: 자산은 노란 폴더, 부채는 하늘색 폴더
  await expect(page.locator('.hg-listrow .hg-lead')).toHaveCount(0);
  const cash = page.getByRole('button', { name: '현금성 폴더 열기, 파일 2개' });
  const debt = page.getByRole('button', { name: '주택 폴더 열기, 파일 1개' });
  await expect(cash.locator('.hg-folder__art img')).toHaveAttribute(
    'src',
    /hub-assets-folder-full/,
  );
  await expect(debt.locator('.hg-folder__art img')).toHaveAttribute('src', /hub-debts-folder-full/);
  await expect(cash.locator('.hg-folder__n')).toHaveText('2');
  await expect(debt.locator('.hg-folder__n')).toHaveText('1');
  await expect(cash.locator('.hg-folder__n')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await axe(page);
  await shotBoth(page, 'asset-art-f01');

  // F-02: 폴더를 열면 머리 제목 앞에 20px 폴더 그림(2026-12-21), 묶음 머리와 대분류 그림은 없앴다
  await page.goto('/assets/items?grp=cash');
  await expect(page.locator('.hg-headfolder img')).toHaveAttribute('src', /hub-assets-folder/);
  await expect(page.locator('.hg-detail .hg-sechead__title')).toHaveCount(0);
  await axe(page);
  await shotBoth(page, 'asset-art-f02');

  // 2026-12-21 ‘대분류 = 폴더’: F-03의 칩 표(‘자주 쓰는 것’·‘더 보기’)는 없애고 폴더 칩 → 파일 칩 두 단계가 됐다
});

test('폴더 지우기(2026-12-21 사용자 결정): 폴더 안 내 파일을 모두 휴지통으로', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets/items?grp=cash');
  // 파일들이 타일로 보이고, 머리 ⋯에 ‘폴더 지우기’
  await expect(page.locator('.hg-file').first()).toBeVisible();
  await page.getByRole('button', { name: '항목 메뉴' }).click();
  await page.getByRole('menuitem', { name: '폴더 지우기' }).click();
  const ask = page.getByRole('alertdialog');
  // 2026-12-22 ‘삭제 흐름 정리’: 폴더를 지우면 그 안 파일이 다 사라지니 제목이 개수를 말한다
  await expect(ask).toContainText('현금성 폴더의 파일 2개를 지울까요?');
  await expect(ask).toContainText('휴지통에서 30일 안에 되살릴 수 있어요');
  await ask.getByRole('button', { name: '지울게요' }).click();
  await expect(page).toHaveURL(/\/assets$/);
  await expect(page.getByText('현금성 폴더를 휴지통으로 옮겼어요')).toBeVisible();
  await expect(page.getByRole('button', { name: '현금성 폴더 열기' })).toHaveCount(0);
});

test('F-02 파일 그리드 간격(2026-12-29 승인 시안): 행 12 열 4, 위 정렬, 그림 60, 긴 이름 줄바꿈', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const base = db.assets.find((a) => a.id === 'c1');
  if (!base) throw new Error('seed에 c1이 없다');
  db.assets.push(
    { ...base, id: 'c3', name: '우리 월급통장', amount: 4_800_000 },
    // 한 줄에 안 들어가는 긴 이름 + 긴 금액(말줄임 없이 줄바꿈되어야 한다)
    { ...base, id: 'c4', name: '주택 잔금 통장 아주 긴 이름을 붙인 파일', amount: 120_000_000 },
  );
  await page.goto('/assets/items?grp=cash&who=me');
  const files = page.locator('.hg-detail .hg-files');
  const tiles = files.locator(':scope > :is(.hg-file, .hg-folderadd)');
  // 내 파일 4(생활비 통장, 비상금, 우리 월급통장, 긴 이름) + ‘+ 파일 추가’ 1 → 한 줄에 셋이라 두 줄
  await expect(tiles).toHaveCount(5);
  await page.evaluate(() => document.fonts.ready);
  // 실제 그려진 자리로 검사한다(계산된 CSS 문자열 비교가 아니라 boundingBox)
  const box = async (l: Locator) => {
    const b = await l.boundingBox();
    if (!b) throw new Error('보이지 않는 요소');
    return b;
  };
  const r0 = await box(tiles.nth(0));
  const r1 = await box(tiles.nth(1));
  const r2 = await box(tiles.nth(2));
  const r3 = await box(tiles.nth(3));
  const r4 = await box(tiles.nth(4));
  const row1 = [r0, r1, r2];
  // 열 간격 4: 같은 줄 옆 타일 사이
  expect(r1.x - (r0.x + r0.width)).toBeCloseTo(4, 0);
  expect(r2.x - (r1.x + r1.width)).toBeCloseTo(4, 0);
  // 옆 여백 0: 그리드 왼쪽 끝에서 첫 타일이 바로 시작
  expect(r0.x).toBeCloseTo((await box(files)).x, 0);
  // 위 정렬: 첫 줄(금액순 — 긴 이름 파일이 맨 앞)의 세 타일 위가 같다
  expect(r1.y).toBeCloseTo(r0.y, 0);
  expect(r2.y).toBeCloseTo(r0.y, 0);
  // 행 간격 12: 첫 줄에서 가장 긴 타일 아래 → 둘째 줄 위
  const row1Bottom = Math.max(...row1.map((r) => r.y + r.height));
  expect(r3.y - row1Bottom).toBeCloseTo(12, 0);
  // 타일 안: 위 여백 8 → 그림 60 → (아래 4 + 간격 4) → 이름. 그림은 가운데
  for (const [i, rect] of row1.entries()) {
    const tile = tiles.nth(i);
    const art = await box(tile.locator('.hg-file__art'));
    const name = await box(tile.locator('.hg-file__name'));
    expect(art.width).toBe(60);
    expect(art.height).toBe(60);
    expect(art.y - rect.y).toBeCloseTo(8, 0);
    expect(name.y - (art.y + art.height)).toBeCloseTo(8, 0);
    expect(art.x + art.width / 2).toBeCloseTo(rect.x + rect.width / 2, 0);
  }
  // 긴 이름은 말줄임 없이 그대로, 이름·금액 모두 타일 밖으로 넘치지 않는다
  const long = tiles.filter({ hasText: '아주 긴 이름' });
  const longName = long.locator('.hg-file__name');
  // 두 줄 이상으로 꺾이는 것은 좁은 터치 화면에서만 확인한다(넓은 창은 타일이 넓어 한 줄에 들어간다)
  if (info.project.name === 'narrow') {
    expect((await box(longName)).height).toBeGreaterThan(22);
  }
  await expect(longName).toHaveText('주택 잔금 통장 아주 긴 이름을 붙인 파일');
  for (const l of [longName, long.locator('.hg-file__value')]) {
    const b = await box(l);
    const t = await box(long);
    expect(b.x).toBeGreaterThanOrEqual(t.x - 0.5);
    expect(b.x + b.width).toBeLessThanOrEqual(t.x + t.width + 0.5);
    expect(await l.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  // 둘째 줄 짧은 타일은 한 줄 이름(두 줄로 늘어나지 않음)
  const short = tiles.filter({ hasText: '생활비 통장' });
  expect((await box(short.locator('.hg-file__name'))).height).toBeLessThanOrEqual(23);
  // ‘+ 파일 추가’ 타일: 같은 위 여백 8, 그림 60 + 아래 4, 글자 15
  const add = files.locator('.hg-folderadd');
  const addArt = await box(add.locator('.hg-addrow__art'));
  const addLabel = add.locator(':scope > span').last();
  expect(addArt.width).toBe(60);
  expect(addArt.height).toBe(60);
  expect(addArt.y - r4.y).toBeCloseTo(8, 0);
  expect((await box(addLabel)).y - (addArt.y + addArt.height)).toBeCloseTo(8, 0);
  await expect(addLabel).toHaveCSS('font-size', '15px');
  // 합계 13 slate, 정렬 버튼, 숨김 표시는 그대로
  await expect(page.locator('.hg-sechead__count')).toHaveCSS('font-size', '13px');
  // 넓은 창 머리의 ‘금액 가리기’ 눈 버튼과 겹치지 않게 ‘금액순’으로 고른다
  await expect(page.getByRole('button', { name: /^금액순/ })).toBeVisible();
  await expect(files.locator('.hg-file.is-hidden .hg-file__hide')).toHaveCount(1);
  await axe(page);
});

test('누구 것 칩: 사람 칩 둘(전체 탭은 2026-12-22에 없애고 목록 보기 버튼으로)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets');
  const chips = page.getByRole('group', { name: '누구 것을 볼까요?' });
  await expect(chips.getByRole('button')).toHaveText(['찬우', '예빈']);
  const assetSum = () =>
    page.getByRole('region', { name: '자산', exact: true }).locator('.hg-sechead__count');
  // 목록 보기는 폴더 대신 한 줄씩(2026-12-23 ‘리스트도 프로필 별로’: 고른 사람 것만, 범위는 폴더 보기와 같다)
  const folderSum = await assetSum().textContent();
  await page.getByRole('button', { name: '목록으로 보기' }).click();
  await expect(page).toHaveURL(/\/assets\?view=list$/);
  await expect(assetSum()).toHaveText(folderSum ?? '');
  await expect(page.locator('.hg-asetgrp__head').first()).toBeVisible();
  // 2026-12-23 사용자 결정 ‘폴더 파일 구조만 추가·수정·삭제’: 목록은 보기 전용 —
  // 추가 칸이 없고, 줄을 누르면 금액 시트가 아니라 그 파일 상세로 간다
  await expect(page.getByRole('button', { name: '자산 추가' })).toHaveCount(0);
  await page
    .getByRole('button', { name: /생활비 통장/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/assets\/[^/]+$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goBack();
  await page.getByRole('button', { name: '폴더로 보기' }).click();
  await expect(page).toHaveURL(/\/assets$/);
  // 예빈 칩: 공동 + 예빈 명의 + 예빈이 ‘총액만’으로 보여 준 합계만
  await chips.getByRole('button', { name: '예빈' }).click();
  await expect(assetSum()).not.toHaveText('208,800,000원');
  await axe(page);
  // 찬우 칩: 파트너 ‘총액만’ 묶음은 빠진다
  await chips.getByRole('button', { name: '찬우' }).click();
  await expect(page.getByRole('region', { name: '자산', exact: true })).toBeVisible();
  // 2026-12-21 제보 “폴더 들어갔다 나오면 전체 탭으로 옮겨져 있음”: 고른 칩은 주소에 남고 ‹로 돌아와도 그대로
  await expect(page).toHaveURL(/\/assets$/);
  await page.getByRole('button', { name: '현금성 폴더 열기' }).click();
  await expect(page).toHaveURL(/\/assets\/items\?grp=cash&who=me$/);
  await page.getByRole('button', { name: '뒤로' }).locator('visible=true').first().click();
  await expect(page).toHaveURL(/\/assets$/);
  await expect(chips.getByRole('button', { name: '찬우' })).toHaveAttribute('aria-pressed', 'true');
});

test('목록 보기 개선안(2026-12-29): 하나뿐인 묶음은 소계 없이, 보이는 줄만 세고 옛 ‘총액만’ 합계는 넣지 않음', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets?view=list');
  const assets = page.getByRole('region', { name: '자산', exact: true });
  const grp = (name: string) => assets.locator('.hg-asetgrp').filter({ hasText: name });
  // 내 것: 공동 + 내 명의, 내 ‘숨기기’(비상금)도 나에게는 줄·개수·합계에 든다
  await expect(assets.locator('.hg-sechead__count')).toHaveText('204,800,000원');
  await expect(assets.locator('.hg-sechead__count')).toHaveCSS('font-size', '13px');
  // 여러 개 묶음은 소계 그대로
  await expect(grp('현금성').locator('.hg-asetgrp__n')).toHaveText('2개');
  await expect(grp('현금성').locator('.hg-asetgrp__sum')).toHaveText('3,000,000원');
  await expect(grp('현금성').getByRole('button', { name: /비상금/ })).toBeVisible();
  // 하나뿐인 묶음은 이름·개수는 두고 소계만 뺀다
  await expect(grp('예금').locator('.hg-asetgrp__n')).toHaveText('1개');
  await expect(grp('예금').locator('.hg-asetgrp__sum')).toHaveCount(0);
  // 줄 금액 15 고정폭, 줄 높이 52 이상
  const row = grp('예금').locator('.hg-listrow').first();
  await expect(row.locator('.hg-listrow__value')).toHaveCSS('font-size', '15px');
  await expect(row.locator('.hg-listrow__value')).toHaveCSS('font-variant-numeric', 'tabular-nums');
  expect((await row.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(52);
  // 파트너 칩: 공동 명의만 보이고, 줄 없이 금액만 있는 옛 ‘총액만’ 투자 묶음(0개 + 4,000,000원)은 그리지 않는다
  await page
    .getByRole('group', { name: '누구 것을 볼까요?' })
    .getByRole('button', { name: '예빈' })
    .click();
  await expect(assets.locator('.hg-sechead__count')).toHaveText('180,000,000원');
  await expect(grp('투자')).toHaveCount(0);
  await expect(assets.getByRole('button', { name: /전세 보증금/ })).toBeVisible();
  await expect(assets.getByRole('button', { name: /비상금/ })).toHaveCount(0);
  await axe(page);
});

test('파트너 자산은 보기만(2026-12-21 사용자 결정): 파트너 칩에는 추가 칸이 없고, 상세도 고칠 수 없음', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 파트너가 ‘모두 보여 주기’로 입력한 항목(내가 고칠 수 없다)
  db.partnerSums.length = 0;
  // 부채는 비워 두고(공동 부채도 빼서) 파트너 쪽 빈 문구를 본다
  db.assets = db.assets.filter((a) => a.side !== 'debt');
  db.assets.push(
    asset({
      id: 'yb1',
      side: 'asset',
      grp: 'cash',
      kind: 'bank',
      name: '예빈 통장',
      amount: 3_000_000,
      owner: 'person',
      owner_user_id: 'yebin',
      created_by: 'yebin',
    }),
  );
  await page.goto('/assets');
  const chips = page.getByRole('group', { name: '누구 것을 볼까요?' });
  await chips.getByRole('button', { name: '예빈' }).click();
  // 파트너 것을 볼 때는 추가 칸이 없다
  await expect(page.getByRole('button', { name: /^(자산|부채) 추가$/ })).toHaveCount(0);
  // 비어 있는 쪽은 문구 한 줄(2026-12-21)
  await expect(page.getByText('예빈님이 입력한 부채가 없어요')).toBeVisible();
  // 파트너 명의 자산 상세는 ‘보기만’(금액 고치기·⋯ 없음)
  await page.goto('/assets/yb1');
  await expect(page.getByText(/볼 수만 있어요|보기만/)).toBeVisible();
  await expect(page.getByRole('button', { name: '금액 고치기' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '항목 메뉴' })).toHaveCount(0);
});

// 2026-12-28 사용자 제보 “파트너에게 숨기기 토글 … 데이터는 바뀌는데 토글이 바뀌는 게 안 보임”:
// 시트가 받은 asset은 열 때의 스냅숏이라 저장해도 그대로였다 — 시트가 켜고 끈 상태를 들고 있어야 한다
test('파일 시트 ‘파트너에게 숨기기’: 누르면 바로 켜지고 저장된다', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets');
  await page.getByRole('button', { name: /현금성 폴더 열기/ }).click();
  await page
    .getByRole('button', { name: /생활비 통장/ })
    .first()
    .click();
  const sw = page.getByRole('switch', { name: '파트너에게 숨기기' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect
    .poll(() => db.assets.find((a) => a.name === '생활비 통장')?.visibility)
    .toBe('private');
  // 다시 끄면 그대로 꺼진다
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => db.assets.find((a) => a.name === '생활비 통장')?.visibility).toBe('all');
});
