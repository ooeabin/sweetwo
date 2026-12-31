import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding, mockRealtime } from './mocks';
import { pickYear } from './wheel';

/** 추가 입구: 넓은 창은 제목 줄 버튼, 좁은 창은 화면 안 회색 ‘+ … 추가’ 줄(AddRow, 2026-11-09 + 버튼 대신) */
// ‘+ … 추가’ 줄. 뼈대(hg-skelpart)의 자리표시 줄은 빼고 본다(2026-12-09 뼈대 모양 2차)
// 자산 관리 F-01 요약, F-02 자산·부채, F-03 추가, F-04 상세(docs/spec/23-assets.md). 찬우, 예빈 합류.

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const heading = (page: Page, name: string | RegExp) =>
  expect(page.getByRole('heading', { name }).first()).toBeVisible();
const NOW = new Date('2026-10-07T10:00:00+09:00');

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

function seed(db: MemDb, joined = true) {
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
  });
  db.space = {
    id: 'space-1',
    created_by: db.me.id,
    couple_state: joined ? 'connected' : 'not_joined',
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
  db.partner = joined
    ? {
        id: 'yebin',
        nickname: '예빈',
        side: 'bride',
        employment: 'regular',
        monthly_income: 2_700_000,
        payday: 10,
        payday_last: false,
        allowance: 500_000,
      }
    : null;
  const me = String(db.me.id);
  db.assets.push(
    asset({
      id: 'a1',
      side: 'asset',
      grp: 'cash',
      kind: 'bank',
      name: '생활비 통장',
      amount: 3_000_000,
      owner: 'joint',
      owner_user_id: null,
      created_by: me,
    }),
    asset({
      id: 'a2',
      side: 'asset',
      grp: 'invest',
      kind: 'stock_kr',
      name: '내 주식',
      amount: 10_000_000,
      principal: 8_000_000,
      owner_user_id: me,
      visibility: 'all',
      created_by: me,
    }),
    asset({
      id: 'a4',
      side: 'debt',
      grp: 'credit',
      kind: 'credit_loan',
      name: '신용대출',
      amount: 1_000_000,
      owner_user_id: me,
      created_by: me,
      updated_at: '2026-05-01T00:00:00Z',
    }),
  );
  if (joined) {
    db.assets.push(
      asset({
        id: 'a3',
        side: 'asset',
        grp: 'deposit',
        kind: 'saving',
        name: '예빈 적금',
        amount: 2_000_000,
        owner_user_id: 'yebin',
        created_by: 'yebin',
      }),
    );
  }
  db.assetHistory.push(
    {
      id: 1,
      asset_id: 'a2',
      amount: 9_000_000,
      source: 'manual',
      recorded_at: '2026-09-01T00:00:00Z',
    },
    {
      id: 2,
      asset_id: 'a2',
      amount: 10_000_000,
      source: 'close',
      recorded_at: '2026-09-24T03:00:00Z',
    },
  );
  db.netWorth.push(
    { month: '2026-09-01', net: 14_200_000, expected: 16_000_000 },
    { month: '2026-10-01', net: 16_000_000, expected: 18_400_000 },
  );
  db.plans.push({
    args: {
      p_label_month: '2026-09-01',
      p_cycle_start: '2026-09-25',
      p_cycle_end: '2026-10-24',
      p_first_adjust: 3_000_000,
      p_merged_close: false,
      p_is_temp: false,
      p_snapshot: { parts: { living: 1_850_000, goalFund: 3_000_000, emergency: 350_000 } },
      p_lines: [],
    },
  });
}

test('요약: 자산·부채 쪽 합계(평가금액 기준, 재기획: 이번 달 카드·계획·정산 요약 없음)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);

  await page.goto('/');
  // 넓은 창은 사이드바 탭, 좁은 창은 홈 자산 관리 타일(2026-11-09 하단 탭 막대 없앰)
  await page
    .getByRole('link', { name: '자산 관리' })
    .or(page.getByRole('button', { name: /^자산 관리/ }))
    .locator('visible=true')
    .first()
    .click();
  await expect(page).toHaveURL(/\/assets$/);
  // 2026-12-22 사용자 결정 ‘순자산 영역 없앰’: 쪽 합계(머리글)로만 본다. 평가금액 기준 3 + 10 + 2 = 1,500만(파트너 ‘총액만’ 합계는 2026-12-30 없앰)
  await expect(page.getByRole('region', { name: '순자산', exact: true })).toHaveCount(0);
  // 예전 ‘예상 순자산’ 줄은 한 숫자 + 전환으로
  await expect(page.locator('.hg-listrow', { hasText: '예상 순자산' })).toHaveCount(0);
  // 2026-11-30 ‘원금으로 보기’ 전환은 없앰
  await expect(page.getByRole('button', { name: /원금으로 보기/ })).toHaveCount(0);
  // 2026-12-21 ‘묶음 폴더 + 자산/부채 머리글’: 쪽 합계는 머리글, 폴더는 묶음마다
  const assetBlock = page.getByRole('region', { name: '자산', exact: true });
  const debtBlock = page.getByRole('region', { name: '부채', exact: true });
  // 내 것 칩(기본): 내 명의 + 공동만
  await expect(assetBlock.locator('.hg-sechead__count')).toHaveText('13,000,000원');
  await expect(debtBlock.locator('.hg-sechead__count')).toHaveText('1,000,000원');
  await expect(page.getByRole('button', { name: /이번 달 계획/ })).toHaveCount(0);
  await expect(page.getByRole('tab')).toHaveCount(0);
  await axe(page);

  await debtBlock.getByRole('button', { name: /폴더 열기/ }).first().click();
  await expect(page).toHaveURL(/\/assets\/items\?grp=/);
  await expect(page.getByRole('button', { name: /신용대출/ })).toContainText('금액이 맞나요?');
});

// 2026-12-22 사용자 결정 ‘순자산 영역 없앰’: F-01 달마다 순자산 막대 검사는 화면과 함께 없앴다

test('자산·부채 목록: 통장 역할 배지 없음, 투자 묶음 줄, 정렬 칩(묶음 안, 기억)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.assets.push(
    asset({
      id: 'a5',
      side: 'asset',
      grp: 'cash',
      kind: 'role_account',
      name: '가족 비상금',
      amount: 1_000_000,
      owner: 'joint',
      owner_user_id: null,
      created_by: String(db.me.id),
      updated_at: '2026-10-05T00:00:00Z',
    }),
  );
  db.accounts.push(
    { id: 'acc-1', role: 'living', name: '생활비 통장', asset_id: 'a1', deleted_at: null },
    { id: 'acc-2', role: 'emergency', name: '가족 비상금', asset_id: 'a5', deleted_at: null },
  );

  // 2026-11-30 종류 목록(F-02 ?grp=): 투자 종류 맨 위 안 판 수익(손익 = 1,000 − 800). 2026-11-04 투자 비중 줄은 뺌
  await page.goto('/assets/items?grp=invest');
  const invest = page.getByRole('region', { name: '투자' });
  await expect(invest).toContainText('안 판 수익');
  // 2026-11-27 강약 기준 2차: 누를 수 없는 보조 정보 줄(15/400, 굵은 금액 아님), 자산 줄과 다른 모양
  const gain = invest.locator('.hg-gainrow');
  await expect(gain).toHaveCSS('font-size', '15px');
  await expect(gain.locator('span').last()).toHaveCSS('font-weight', '400');
  await expect(gain.getByRole('button')).toHaveCount(0);
  await expect(invest).not.toContainText('투자 비중');
  await expect(invest).toContainText('+2,000,000원(+25%)');

  await page.goto('/assets/items?grp=cash');
  const cash = page.getByRole('region', { name: '현금성' });
  // 통장 역할 배지는 재기획으로 없앰
  await expect(cash.getByRole('button', { name: /생활비 통장/ })).not.toContainText('공동 생활비');
  const names = () => cash.locator('.hg-file').allTextContents();
  // 기본 = 금액 큰 순
  expect((await names())[0]).toContain('생활비 통장');
  // 2026-11-24 정렬 칩 넷 대신 글자 버튼 “금액순” 하나 + 시트(고른 것을 다시 고르면 반대로)
  await expect(page.getByRole('group', { name: '정렬' })).toHaveCount(0);
  const sortBtn = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(sortBtn('금액순, 내림차순')).toBeVisible();
  await sortBtn('금액순, 내림차순').click();
  const sheet = page.getByRole('dialog', { name: '정렬' });
  await expect(sheet.getByRole('radio')).toHaveText([/이름순/, /누구 몫순/, /금액순/, /수정일순/]);
  await expect(sheet).toContainText('큰 금액부터');
  await sheet.getByRole('radio', { name: /이름순/ }).click();
  await expect(sortBtn('이름순, 오름차순')).toBeVisible();
  expect((await names())[0]).toContain('가족 비상금');
  await sortBtn('이름순, 오름차순').click();
  await page
    .getByRole('dialog', { name: '정렬' })
    .getByRole('radio', { name: /이름순/ })
    .click();
  await expect(sortBtn('이름순, 내림차순')).toBeVisible();
  expect((await names())[0]).toContain('생활비 통장');
  await axe(page);
  await page.reload();
  await expect(sortBtn('이름순, 내림차순')).toBeVisible();
});

test('자산·부채 목록 → 상세: 묶음, 금액 수정, 삭제 확인창(파트너 합계만 줄은 2026-12-30 없앰)', async ({
  page,
}) => {
  test.setTimeout(60_000); // 2026-11-30 종류 목록 셋(투자·현금성·예금·적금)을 오가서 길어짐
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);

  // 2026-12-20 하위 탭 없음, 폴더 카드 → 폴더 열기(F-02 ?side=), 그 side 안 묶음 섹션
  await page.goto('/assets');
  await expect(page.getByRole('tablist')).toHaveCount(0);
  // 2026-12-22 ‘전체 탭은 목록’: 폴더는 사람 칩에서 열고, 파트너 합계까지 보려면 주소로 연다
  await page.getByRole('button', { name: /투자 폴더 열기/ }).click();
  await page.goto('/assets/items?grp=invest');
  const invest = page.getByRole('region', { name: '투자' });
  // 2026-12-30: 파트너 ‘총액만’ 합계 줄(“예빈님 자산 2개”)은 없앰
  await expect(invest).not.toContainText('예빈님 자산 2개');
  await axe(page);
  await page.goto('/assets/items?grp=cash');
  // 2026-12-21 사용자 결정 “파일 내에서 구분”: 공동 명의는 파일 그림 위 프로필 사진 둘로 보여 준다
  await expect(
    page.getByRole('button', { name: /생활비 통장/ }).locator('.hg-file__who img'),
  ).toHaveCount(2);

  // 파트너 명의는 볼 수만
  await page.goto('/assets/items?grp=deposit');
  await page.getByRole('button', { name: /예빈 적금/ }).click();
  await expect(page.getByText('예빈님 항목이라 볼 수만 있어요')).toBeVisible();
  await expect(page.getByRole('button', { name: '시세 바꾸기' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '항목 메뉴' })).toHaveCount(0);

  await page.goto('/assets/a2');
  await heading(page, '내 주식');
  // 7번 안 판 수익 “+200만 원(+25%)” / “원금 800만 원”(2026-11-12 S8-13)
  await expect(page.getByRole('region', { name: '금액' })).toContainText('+2,000,000원(+25%)');
  await expect(page.getByRole('region', { name: '금액' })).toContainText('원금 8,000,000원');
  // 기록은 직접 고친 것만(23 F-04 5번, 2026-12-22 ‘수정 내역’ → ‘기록’)
  await expect(page.getByRole('region', { name: '기록' })).not.toContainText('월말 정리');
  await axe(page);
  // 2026-12-22: 시세도 ‘늘었어요’로 더한다(1,000만 + 200만)
  await page.getByRole('button', { name: '늘었어요' }).click();
  await page.getByRole('textbox', { name: '얼마나 늘었어요?' }).fill('2000000');
  await page.getByRole('button', { name: '저장하기' }).click();
  // 2026-12-22: 시트가 닫히고 금액이 바로 바뀐다(화면이 보이게 바뀌므로 Toast는 띄우지 않는다)
  await expect.poll(() => db.assets.find((a) => a.id === 'a2')?.amount).toBe(12_000_000);
  await expect(page.getByRole('region', { name: '기록' })).toContainText('12,000,000원');

  // 2026-12-22 사용자 결정 ‘공개 범위 기능 없애자’: 상세에 공개 범위 줄이 없다
  await expect(page.getByRole('button', { name: /공개 범위/ })).toHaveCount(0);

  // 2026-12-04 ‘확인창 기준’: 지우기는 늘 확인창(휴지통으로 가니 되살릴 수 있다고 알려 줌), 되돌리기 Toast 없음
  await page.getByRole('button', { name: '항목 메뉴' }).click();
  await page.getByRole('menuitem', { name: '삭제' }).click();
  const del = page.getByRole('alertdialog', { name: '내 주식을 지울까요?' });
  await expect(del.getByText('휴지통에서 30일 안에 되살릴 수 있어요')).toBeVisible();
  await del.getByRole('button', { name: '지울게요' }).click();
  // 2026-12-20 ‘폴더 재구성’: 바로 열린 F-04의 ‹ = 그 side 폴더 열기(F-02 ?side=)
  await expect(page).toHaveURL(/\/assets\/items\?side=asset/);
  await expect(page.locator('.hg-toast')).toContainText('휴지통으로 옮겼어요');
  await expect(page.getByRole('button', { name: /내 주식/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '되돌리기' })).toHaveCount(0);
});

test('추가: 종류 → 이름으로 파일을 만들고, 파일을 눌러 상세(금액·만기·월 납입액) 입력', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);

  // 2026-12-30 사용자 결정 ‘안 쓰이는 화면 정리’: 전체 화면 F-03은 없앰. 추가는 폴더 홈의 폴더 고르기 시트
  // → 폴더 안 ‘+ 파일 추가’ 시트(종류 → 금액, 2026-12-22)뿐이다. 밖에서 오는 입구는 `?add=`로 그 시트를 바로 연다
  // (시드에 예금·적금 파일이 이미 있어 폴더 고르기 시트에는 그 폴더가 없다 — 폴더를 열어 ‘+ 파일 추가’)
  await page.goto('/assets/items?grp=deposit');
  await page.getByRole('button', { name: '파일 추가' }).click();
  await page
    .getByRole('dialog', { name: '어떤 파일을 추가할까요?' })
    .getByRole('button', { name: '정기예금', exact: true })
    .click();
  const amountStep = page.getByRole('dialog', { name: '정기예금 금액' });
  await expect(amountStep.getByRole('button', { name: '잘 모르겠어요' })).toHaveCount(0);
  await axe(page);
  await amountStep.getByRole('textbox', { name: '금액' }).fill('1200000');
  await amountStep.getByRole('button', { name: '저장하기' }).click();
  await expect.poll(() => db.assets.at(-1)?.amount).toBe(1_200_000);
  expect(db.assets.at(-1)).toMatchObject({
    side: 'asset',
    grp: 'deposit',
    kind: 'term_deposit',
    name: '정기예금',
    owner: 'person',
    owner_user_id: db.me.id,
    visibility: 'all',
  });
  // 만든 파일을 누르면 금액 시트, ‘상세 보기’로 상세(F-04)에서 만기·월 납입액
  await page.getByRole('button', { name: /^정기예금/ }).first().click();
  await page.getByRole('button', { name: '상세 보기' }).click();
  await expect(page).toHaveURL(/\/assets\/[^/]+$/);
  await heading(page, '정기예금');
});

test('추가: 어드민 항목 이름 목록(AD-19)을 칩에 입힘(숨긴 기본 항목은 빠지고, 새 칩은 따르는 항목 질문)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.kindNames = [
    {
      id: 'k1',
      grp: 'deposit',
      base: 'term_deposit',
      name: '정기예금',
      added: false,
      hidden: true,
    },
    {
      id: 'k2',
      grp: 'deposit',
      base: 'policy_saving',
      name: '청년도약계좌',
      added: true,
      hidden: false,
    },
  ];
  // 2026-12-30 F-03 화면 없앰: 폴더 고르기 시트 → 폴더 안 ‘+ 파일 추가’ 시트의 종류 칩에서 본다
  await page.goto('/assets/items?grp=deposit');
  await page.getByRole('button', { name: '파일 추가' }).click();
  const chips = page.getByRole('dialog', { name: '어떤 파일을 추가할까요?' });
  // 시드에 이미 있는 ‘적금’은 빠진다(이미 고른 항목은 직접 입력 빼고 없어짐, 2026-12-22)
  await expect(
    chips.getByRole('button', { name: /^(적금|정책형 적금|청년도약계좌|직접 입력)$/ }),
  ).toHaveText(['정책형 적금', '청년도약계좌', '직접 입력']);
  await chips.getByRole('button', { name: '청년도약계좌' }).click();
  await expect(page.getByRole('dialog', { name: '청년도약계좌 금액' })).toBeVisible();
});


// 2026-12-22 사용자 결정 ‘잘 모르겠어요 제거’: F-04 금액 구간 칩(추정 저장) 길과 그 검사는 없앴다

test('주택 대출: 파일을 만들고 상세에서 월 상환액을 넣으면 목록 줄에 “매달”', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db); // 2026-12-07 ADR 0013: 앱은 둘이어야 시작한다

  // 2026-12-30 F-03 화면 없앰: 폴더 고르기 시트 → 파일 추가 시트(종류 → 금액)
  await page.goto('/assets?add=debt');
  const folderSheet = page.getByRole('dialog', { name: '어떤 폴더를 추가할까요?' });
  await folderSheet.getByRole('button', { name: '주택', exact: true }).click();
  await folderSheet.getByRole('button', { name: '확인' }).click();
  await page.getByRole('button', { name: '파일 추가' }).click();
  await page
    .getByRole('dialog', { name: '어떤 파일을 추가할까요?' })
    .getByRole('button', { name: '주택담보대출', exact: true })
    .click();
  const amountStep = page.getByRole('dialog', { name: '주택담보대출 금액' });
  await amountStep.getByRole('textbox', { name: '금액' }).fill('200000000');
  await amountStep.getByRole('button', { name: '저장하기' }).click();
  await expect.poll(() => db.assets.at(-1)?.amount).toBe(200_000_000);
  await page.goto(`/assets/${db.assets.at(-1)?.id ?? ''}`);
  await page.getByRole('button', { name: /월 상환액/ }).click();
  await page.getByRole('textbox', { name: '월 상환액' }).fill('1200000');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect.poll(() => db.assets.at(-1)?.monthly_payment).toBe(1_200_000);
  await page.goto('/assets/items?grp=housing_loan');
  // 2026-12-21 파일 타일에는 이름·금액만(월 상환액은 상세에서 본다. 2026-12-22부터 타일은 금액 시트라 주소로 연다)
  const id = db.assets.at(-1)?.id ?? '';
  await page.goto(`/assets/${id}`);
  await expect(page.getByRole('button', { name: /월 상환액/ })).toContainText('1,200,000원');
});

test('F-04 금액 증감은 지금 값 위에(30 동기화 2장): 예빈님이 먼저 바꿨어도 늘어난 만큼만 더한다', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets/a1');
  await heading(page, '생활비 통장');
  const a1 = db.assets.find((a) => a.id === 'a1');
  if (!a1) throw new Error('seed');
  // 화면을 연 뒤 예빈이 먼저 고침(300만 → 350만)
  Object.assign(a1, {
    amount: 3_500_000,
    updated_by: 'yebin',
    updated_at: new Date(NOW.getTime() - 20_000).toISOString(),
  });
  // 2026-12-22 사용자 결정 ‘늘었어요 / 줄었어요’: 예전 ‘어느 쪽으로 할까요?’ 고르기 대신
  // 늘어난 만큼(20만)을 **지금 값**(350만)에 더해 370만이 된다
  await page.getByRole('button', { name: '늘었어요' }).click();
  await page.getByRole('textbox', { name: '얼마나 늘었어요?' }).fill('200000');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect.poll(() => a1.amount).toBe(3_700_000);
  await expect(page.getByRole('group', { name: '어느 쪽으로 할까요?' })).toHaveCount(0);
});

test('자산 관리 빈 상태(F-01, 2026-12-03 안내 판): 주 버튼 → F-03 칩 표 → 그 종류를 고름', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db); // 2026-12-07 ADR 0013: 앱은 둘이어야 시작한다
  db.assets.length = 0;
  await page.goto('/assets');
  // 예전 회색 보조 버튼 ‘자산 입력하고 순위 보기’와 ‘무엇부터 입력해 볼까요?’ 칩 묶음은 없앰
  await expect(page.getByRole('button', { name: '자산 입력하고 순위 보기' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '무엇부터 입력해 볼까요?' })).toHaveCount(0);
  // 2026-12-21: 빈 상태도 폴더 홈(순위 줄은 그대로). 항목이 없으면 폴더 없이 ‘+ 파일 추가’
  await expect(page.locator('.hg-folder')).toHaveCount(0);
  await expect(page.getByRole('region', { name: '자산', exact: true })).toBeVisible();
  await axe(page);
  // 2026-12-30 F-03 화면 없앰: 옛 주소 /assets/new는 폴더 고르기 시트를 연 폴더 홈으로
  await page.goto('/assets/new');
  await expect(page).toHaveURL(/\/assets$/);
  await expect(page.getByRole('dialog', { name: '어떤 폴더를 추가할까요?' })).toBeVisible();
});

test('자산 순위(F-08 (나)): 출생연도가 없으면 ‘또래 가구 중간값 보기’ → S-11i(직접 골라야 저장) → 또래 가구 중간값(2026-11-13 v2.2)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.me.birth_year = null;
  await page.goto('/assets/rank');
  // 직접 들어오면 동의창이 먼저 뜬다 — 미루고 또래 흐름을 본다
  const consent = page.getByRole('alertdialog');
  await expect(consent).toBeVisible();
  await consent.getByRole('button', { name: '다음에 볼게요' }).click();
  await expect(consent).toHaveCount(0);
  await expect(page.getByText(/상위 \d+%/)).toHaveCount(0);
  // 2026-12-31 ‘순위 문구 위계’: 연결 + 동의 전이라 순위 약속 머리 + 출생연도 줄
  await expect(page.getByText('우리 순자산은 상위 몇 %일까요?')).toBeVisible();
  const ask = page.getByRole('button', { name: /또래 가구 중간값 보기/ });
  await expect(ask).toContainText('출생연도를 입력하면 볼 수 있어요');
  await axe(page);
  await ask.click();
  await expect(page).toHaveURL(/\/settings\/me\/birth-year\?from=rank$/);
  await expect(page.getByRole('heading', { name: '출생연도 입력' })).toBeVisible();
  // 2026-12-30 승인 시안: 처음 입력은 고른 해 없이 시작해 직접 골라야 저장(2026-11-13 ‘처음 위치 그대로 저장’을 바꿈)
  await expect(page.getByRole('button', { name: '출생연도, 연도 선택' })).toBeVisible();
  await expect(page.getByRole('button', { name: '저장하기' })).toBeDisabled();
  await pickYear(page, '출생연도', 1993);
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(/\/assets\/rank$/);
  expect(db.me.birth_year).toBe(1993);
  const again = page.getByRole('alertdialog');
  if (await again.isVisible().catch(() => false)) {
    await again.getByRole('button', { name: '다음에 볼게요' }).click();
    await expect(again).toHaveCount(0);
  }
  await expect(
    page.getByRole('region', { name: '30대 가구 순자산 중간값' }).locator('.hg-statblock__big'),
  ).toHaveText('155,850,000원');
  await expect(page.getByRole('button', { name: /또래 가구 중간값 보기/ })).toHaveCount(0);
});

// ── QA 8구간(2026-11-12) ────────────────────────────────────────────────

test('F-04 저장: 되돌리기 없이 그냥 저장(2026-12-04), 처음 값은 기록에 없음(D3)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.assetHistory.push({
    id: 9,
    asset_id: 'a1',
    amount: 3_000_000,
    source: 'created',
    recorded_at: '2026-09-01T00:00:00Z',
  });
  await page.goto('/assets/a1');
  await heading(page, '생활비 통장');
  // 2026-12-22 사용자 결정 ‘쓸데없는 건 빼고’: 고친 적이 없으면 기록 묶음을 두지 않는다
  await expect(page.getByRole('region', { name: '기록' })).toHaveCount(0);
  // 2026-12-22 사용자 결정: 상세에서도 금액은 ‘늘었어요 / 줄었어요’로 고친다(기본 금액은 글자로만)
  await page.getByRole('button', { name: '늘었어요' }).click();
  await page.getByRole('textbox', { name: '얼마나 늘었어요?' }).fill('500000');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect.poll(() => db.assets.find((a) => a.id === 'a1')?.amount).toBe(3_500_000);
  // 2026-12-04 사용자 결정: 값 수정은 되돌리기 없이 그냥 저장(잘못 고쳤으면 같은 자리에서 다시 고침)
  await expect(page.getByRole('button', { name: '되돌리기' })).toHaveCount(0);
  await expect(page.locator('.hg-fdhero__amt')).toHaveText('3,500,000원');
});

test('F-04 저장 실패: “저장하지 못했어요” + 원래 값, 권한 밖(0행)은 “볼 수만 있어요”(S8-16)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  let mode: 'fail' | 'none' = 'fail';
  await page.route('**/rest/v1/asset?*', async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    if (mode === 'fail') return route.fulfill({ status: 500, body: '{}' });
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '[]',
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  });
  await page.goto('/assets/a1');
  await heading(page, '생활비 통장');
  await page.getByRole('button', { name: '늘었어요' }).click();
  await page.getByRole('textbox', { name: '얼마나 늘었어요?' }).fill('500000');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByText('저장하지 못했어요')).toBeVisible();
  // 2026-12-22: 실패하면 금액은 그대로(상세의 큰 글자)
  await expect(page.locator('.hg-fdhero__amt')).toHaveText('3,000,000원');
  mode = 'none';
  await page.getByRole('textbox', { name: '얼마나 늘었어요?' }).fill('500000');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByText('예빈님 항목이라 볼 수만 있어요')).toBeVisible();
  expect(db.assets.find((a) => a.id === 'a1')?.amount).toBe(3_000_000);
});

test('합계가 999억을 넘으면 “999억+”(S8-02): 요약, 목록, 홈 타일이 멈추지 않음', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const me = String(db.me.id);
  for (const id of ['big1', 'big2'])
    db.assets.push(
      asset({
        id,
        side: 'asset',
        grp: 'real_estate',
        kind: 'house',
        name: id === 'big1' ? '빌딩' : '땅',
        amount: 90_000_000_000,
        owner_user_id: me,
        created_by: me,
      }),
    );
  await page.goto('/assets');
  // 2026-12-21 쪽 머리글 합계와 묶음 폴더 합계(2026-12-22 순자산 영역은 없앰, 전체 탭은 목록이라 내 것 칩에서 본다)
  await expect(
    page.getByRole('region', { name: '자산', exact: true }).locator('.hg-sechead__count'),
  ).toHaveText('999억+');
  await expect(page.getByRole('button', { name: '부동산 폴더 열기' })).toContainText('999억+');
  await page.goto('/assets/items?side=asset');
  await expect(page.getByRole('region', { name: '부동산' })).toContainText('999억+');
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^자산 관리/ })).toContainText('999억+');
});

test('F-02 못 불러옴: 오류 카드 + 다시 시도(S8-04), 내 항목은 묶음 합계에 그대로', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const me = String(db.me.id);
  db.assets.push(
    asset({
      id: 'p1',
      side: 'asset',
      grp: 'cash',
      kind: 'cash',
      name: '비상금',
      amount: 700_000,
      owner_user_id: me,
      visibility: 'private',
      created_by: me,
    }),
  );
  let fail = true;
  await page.route('**/rest/v1/asset?*', (route) =>
    fail && route.request().method() === 'GET'
      ? route.fulfill({ status: 500, body: '{}' })
      : route.fallback(),
  );
  await page.goto('/assets/items?side=asset');
  // 2026-12-31: 공통 못 불러옴 카드(제목 한 줄 + 작은 주 버튼 ‘다시 시도’)
  await expect(page.getByRole('status').filter({ hasText: '잠시 문제가 생겼어요' })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('button', { name: '다시 시도' })).toBeVisible();
  // 2026-12-20 폴더 열기: 머리 제목 = side 이름(“자산”), 섹션은 받은 뒤
  await expect(page.getByRole('heading', { name: '자산' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /금액순/ })).toHaveCount(0);
  fail = false;
  await page.getByRole('button', { name: '다시 시도' }).click();
  const cash = page.getByRole('region', { name: '현금성' });
  // 2026-12-22 ‘공개 범위 기능 없애자’: ‘숨김’ 꼬리표는 없다. 묶음 머리 합계 = 생활비 통장 300만 + 비상금 70만
  await expect(cash.locator('.hg-sechead')).toContainText('3,700,000원');
  await axe(page);
});

test('Realtime: 상대가 공동 자산을 고치면 목록이 바로 바뀜(S8-06)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const rt = await mockRealtime(page);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets/items?grp=cash');
  await expect(page.getByRole('button', { name: /생활비 통장/ })).toContainText('3,000,000원');
  await expect.poll(() => rt.subscribed('asset')).toBeGreaterThan(0);
  const a1 = db.assets.find((a) => a.id === 'a1');
  if (a1) a1.amount = 4_200_000;
  rt.emit('asset', 'UPDATE', { id: 'a1', space_id: 'space-1' });
  await expect(page.getByRole('button', { name: /생활비 통장/ })).toContainText('4,200,000원');
});

test('자산 관리는 늘 한 장 목록으로 들어감(2026-11-30 하위 탭 기억 없앰), 넓은 창 ‘+ 추가’는 보조 버튼(S8-11)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/assets/items?grp=cash');
  await expect(page.getByRole('heading', { name: '현금성' }).first()).toBeVisible();
  await page.goto('/assets');
  const add = page.locator('.hg-wide-only.hg-btn');
  if (await add.isVisible()) await expect(add).toHaveClass(/hg-btn--secondary/);
  await page.goto('/');
  await page
    .getByRole('link', { name: '자산 관리' })
    .or(page.getByRole('button', { name: /^자산 관리/ }))
    .locator('visible=true')
    .first()
    .click();
  await expect(page).toHaveURL(/\/assets$/);
});

test('금리는 0~30% 소수 1자리(D5, F-03g와 F-04 같음), 보증금은 팔기 없음(S8-15)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db); // 2026-12-07 ADR 0013: 앱은 둘이어야 시작한다
  const me = String(db.me.id);
  db.assets.push(
    asset({
      id: 'dep',
      side: 'asset',
      grp: 'real_estate',
      kind: 'deposit_money',
      name: '전세 보증금',
      amount: 200_000_000,
      principal: 200_000_000,
      owner_user_id: me,
      created_by: me,
    }),
  );
  await page.goto('/assets/dep/sold');
  await expect(page).toHaveURL(/\/assets$/);

  // 2026-12-30 F-03 화면 없앰: 파일 추가 시트로 만들고, 금리는 상세(F-04)에서 넣는다
  await page.goto('/assets/items?grp=credit');
  await page.getByRole('button', { name: '파일 추가' }).click();
  await page
    .getByRole('dialog', { name: '어떤 파일을 추가할까요?' })
    .getByRole('button', { name: '마이너스통장', exact: true })
    .click();
  const amountStep = page.getByRole('dialog', { name: '마이너스통장 금액' });
  await amountStep.getByRole('textbox', { name: '금액' }).fill('5000000');
  await amountStep.getByRole('button', { name: '저장하기' }).click();
  await expect.poll(() => db.assets.find((x) => x.name === '마이너스통장')?.amount).toBe(5_000_000);
  await page.goto(`/assets/${db.assets.find((x) => x.name === '마이너스통장')?.id ?? ''}`);
  await page.getByRole('button', { name: /금리/ }).click();
  const dlg = page.getByRole('dialog');
  const rate = dlg.getByLabel('금리', { exact: true });
  // 2026-12-29: 제목은 시트 머리 한 번만(칸 이름표는 hg-sr), 월 납입액과 같은 밑줄 칸 + 오른쪽 단위 %
  await expect(dlg.locator('label.hg-sr', { hasText: '금리' })).toHaveCount(1);
  await expect(dlg.locator('.hg-field__label')).toHaveCount(0);
  await expect(rate).toHaveClass(/hg-amount__value/);
  await expect(dlg.locator('.hg-amount .hg-amount__unit')).toHaveText('%');
  await rate.fill('30.5');
  await expect(dlg.getByText('0~30% 사이로 입력해 주세요')).toBeVisible();
  await expect(rate).toHaveAttribute('aria-invalid', 'true');
  await expect(rate).toHaveAccessibleDescription('0~30% 사이로 입력해 주세요');
  await expect(dlg.locator('.hg-amount')).toHaveClass(/is-error/);
  await expect(dlg.getByRole('button', { name: '저장하기' })).toBeDisabled();
  await rate.fill('4.25');
  await expect(dlg.getByText('0~30% 사이로 입력해 주세요')).toBeVisible();
  await rate.fill('4.5');
  await expect(dlg.getByText('0~30% 사이로 입력해 주세요')).toHaveCount(0);
  await expect(rate).not.toHaveAttribute('aria-invalid', 'true');
  // Enter로 저장
  await rate.press('Enter');
  await expect.poll(() => db.assets.find((x) => x.name === '마이너스통장')?.interest_rate).toBe(4.5);
});

test('F-04 맨 위는 W-10 모양(오렌지 채움 버튼 없음), 값 고치기는 시트, 만기일은 달력 시트(type=date 없음)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const me = String(db.me.id);
  db.assets.push(
    asset({
      id: 'sv1',
      side: 'asset',
      grp: 'deposit',
      kind: 'saving',
      name: '여행 적금',
      amount: 12_000_000,
      maturity_date: '2027-05-20',
      paid_count: 24,
      owner_user_id: me,
      created_by: me,
    }),
  );
  await page.goto('/assets/sv1');
  await heading(page, '여행 적금');
  // 2026-12-22 사용자 결정 ‘상세 보기 화면도 템플릿 상세 보기와 통일’: 월급 줄 상세(W-10)와 같은 틀 —
  // 질문 제목 + 늘 열려 있는 금액 칸(빠른 칩). 예전 큰 금액 글자(hg-fdhero)는 보기만일 때만 쓴다
  // 2026-12-22 사용자 결정 ‘기본 금액은 인풋이 아니라 그냥 텍스트로’: 큰 금액 글자 + ‘늘었어요 / 줄었어요’
  await expect(page.locator('.hg-fdhero__amt')).toHaveText('12,000,000원');
  await expect(page.getByRole('button', { name: '늘었어요' })).toBeVisible();
  await expect(page.getByRole('button', { name: '줄었어요' })).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: /만기일/ }).click();
  const sheet = page.getByRole('dialog', { name: '만기일' });
  await expect(sheet.getByRole('grid')).toBeVisible();
  await expect(sheet.getByRole('spinbutton')).toHaveCount(0);
  await expect(page.locator('input[type="date"]')).toHaveCount(0);
  await sheet.getByRole('gridcell', { name: /^2027년 5월 21일/ }).click();
  await sheet.getByRole('button', { name: /선택$/ }).click();
  await expect(page.getByText('저장했어요')).toBeVisible();
  // 2026-12-29 납입 회차 시트: 월 납입액과 같은 밑줄 칸 + 오른쪽 단위 ‘회’, 이름표는 hg-sr, 범위 밖은 오류 연결
  await page.getByRole('button', { name: /납입 회차/ }).click();
  const countSheet = page.getByRole('dialog', { name: '납입 회차' });
  const count = countSheet.getByLabel('납입 회차', { exact: true });
  await expect(count).toHaveValue('24');
  await expect(count).toHaveClass(/hg-amount__value/);
  await expect(countSheet.locator('.hg-amount .hg-amount__unit')).toHaveText('회');
  await expect(countSheet.locator('.hg-field__label')).toHaveCount(0);
  await count.fill('1000');
  await expect(count).toHaveAttribute('aria-invalid', 'true');
  await expect(countSheet.getByRole('button', { name: '저장하기' })).toBeDisabled();
  await count.fill('25');
  await countSheet.getByRole('button', { name: '저장하기' }).click();
  await expect.poll(() => db.assets.find((a) => a.id === 'sv1')?.paid_count).toBe(25);
  // 금액은 ‘늘었어요’ 시트로 더한다(1,200만 + 100만)
  await page.getByRole('button', { name: '늘었어요' }).click();
  await page.getByRole('textbox', { name: '얼마나 늘었어요?' }).fill('1000000');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect.poll(() => db.assets.find((a) => a.id === 'sv1')?.amount).toBe(13_000_000);
});

