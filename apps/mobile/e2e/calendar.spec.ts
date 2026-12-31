import { test, expect, type Page } from '@playwright/test';
import { setYearMonth } from './wheel';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding } from './mocks';

/** 날짜 칸(2026-12-28: 누르면 그 날 시트 — 일정이 없으면 바로 ‘일정 넣기’ 시트) */
const day = (page: Page, name: RegExp) =>
  page.getByRole('button', { name }).locator('visible=true').first();

// 캘린더(docs/spec/24-calendar.md, 재기획): 금융 일정과 경조사. 찬우(월급날 25일)와 합류한 예빈(10일)

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');
/** Y-04 머리 “10월 ⌄”를 눌러 연·월 칸 시트에서 그 달로 이동(2026-11-27: 머리 ‹ ›는 없음) */
async function goCalMonth(page: Page, y: number, m: number) {
  await page.getByRole('button', { name: /, 달 고르기$/ }).click();
  const sheet = page.getByRole('dialog', { name: '연·월 고르기' });
  await setYearMonth(page, y, m);
  await sheet.getByRole('button', { name: `${y}년 ${m}월 보기` }).click();
  await expect(sheet).toHaveCount(0);
}

function seed(db: MemDb) {
  Object.assign(db.me, {
    nickname: '찬우',
    side: 'groom',
    employment: 'regular',
    monthly_income: 3_500_000,
    payday: 25,
    payday_last: false,
    allowance: 500_000,
    onboarding_step: 'O-67',
    onboarding_done_at: '2026-09-20T01:00:00Z',
    space_id: 'space-1',
  });
  db.space = {
    id: 'space-1',
    created_by: db.me.id,
    couple_state: 'connected',
    partner_nickname: '예빈',
    marriage_status: 'married',
    partner_income: 2_500_000,
    fixed_total: 1_000_000,
    living_budget: 550_000,
    loan_repayment: 300_000,
    split_mode: 'half',
    account_mode: 'roles',
    base_day: 25,
    base_day_last: false,
    joint_cycle_day: null,
  };
  db.partner = {
    id: 'yebin',
    nickname: '예빈',
    side: 'bride',
    employment: 'regular',
    monthly_income: 2_500_000,
    payday: 10,
    payday_last: false,
    allowance: 500_000,
  };
  // 확인할 손 줄이 남은 이번 사이클(9월 25일 ~ 10월 24일): 월급날 확인 목록 안내는 손 줄이 남았을 때만 보임(2026-11-15)
  db.checklists.push({
    id: 'cl-1',
    split_id: 'split-1',
    owner_user_id: db.me.id,
    label: '9월 월 수입',
    cycle_start: '2026-09-25',
    cycle_end: '2026-10-24',
    state: 'open',
    pay_check_line: [
      {
        id: 'cl-1-l1',
        kind: 'saving',
        name: '여행',
        planned: 100_000,
        actual: null,
        state: 'wait',
        checked_by: null,
        checked_at: null,
      },
    ],
  });
  db.assets.push({
    id: 'a-sav',
    side: 'asset',
    grp: 'deposit',
    kind: 'saving',
    name: '청년 적금',
    amount: 3_000_000,
    principal: null,
    maturity_date: '2026-10-30',
    owner: 'joint',
    owner_user_id: null,
    visibility: 'all',
    status: 'held',
    created_by: db.me.id,
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-10-01T00:00:00Z',
    deleted_at: null,
  });
  db.goals.push(
    {
      id: 'g-trip',
      template: 'travel',
      name: '여행',
      kind: 'once',
      priority: 1,
      target_amount: 3_000_000,
      other_held: 500_000,
      deadline: '2026-11-01',
      status: 'active',
      owner_user_id: null,
      details: {},
      created_by: db.me.id,
      created_at: '2026-09-01T00:00:00Z',
      deleted_at: null,
    },
    {
      id: 'g-done',
      template: 'car',
      name: '자동차',
      kind: 'once',
      priority: 2,
      target_amount: 1_000_000,
      other_held: 1_000_000,
      deadline: '2026-10-20',
      status: 'achieved',
      // 축하는 이미 봄(월급 탭에서 축하로 넘어가지 않게)
      achieved_seen: [db.me.id],
      owner_user_id: null,
      details: {},
      created_by: db.me.id,
      created_at: '2026-09-01T00:00:00Z',
      deleted_at: null,
    },
  );
}

const care = (o: Record<string, unknown>) => ({
  id: 'c-1',
  category: 'couple',
  kind: 'custom',
  name: '어머니 생신',
  member_id: null,
  side: null,
  date_rule: 'solar_yearly',
  month: 10,
  day: 20,
  leap: false,
  once_on: null,
  budget: 300_000,
  carer: 'together',
  alerts: [30, 7],
  status: 'todo',
  status_on: null,
  memo: null,
  secret: false,
  auto: null,
  auto_moves: true,
  created_by: 'chanwoo',
  created_at: '2026-09-01T00:00:00Z',
  updated_at: '2026-09-01T00:00:00Z',
  deleted_at: null,
  ...o,
});

/** 금액 시트(날짜 시트의 ‘금액’ 줄)에서 금액을 넣고 확인 */
async function fillAmountSheet(page: Page, won: number) {
  const sheet = page.getByRole('dialog', { name: '사용할 금액을 메모해 둘까요?' });
  await sheet.getByRole('spinbutton').or(sheet.getByRole('textbox')).first().fill(String(won));
  await sheet.getByRole('button', { name: '확인' }).click();
}

// 달력 Y-04(2026-12-28 사용자 결정으로 크게 바뀜): 거르는 탭·고른 날 영역·한 주 접기·선물 기록·‘다녀왔어요’ 기록을 모두 없애고,
// 날짜를 누르면 그 날 시트(일정 보기 + 넣기), 비어 있는 날은 바로 넣는 시트. 줄은 아무 데도 가지 않는다.
// 금융 일정은 머리 오른쪽 아이콘 버튼 → 따로 목록 화면

test('달력(Y-04): 탭·고른 날 영역·접기 손잡이 없음, 오늘 칸에 Today, 일정 있는 날은 그림', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/calendar');
  await expect(page.locator('.hg-cal__day')).toHaveCount(35);
  // 거르는 탭·한 주 접기 손잡이·화면 안 추가 줄은 없다
  await expect(page.getByRole('tab')).toHaveCount(0);
  await expect(page.locator('.hg-cal__handle')).toHaveCount(0);
  await expect(page.locator('.hg-addrow')).toHaveCount(0);
  await expect(page.locator('.hg-cal__agenda')).toHaveCount(0);
  // 오늘(10월 7일)은 일정이 없어 칸에 ‘Today’
  await expect(day(page, /^10월 7일/)).toContainText('Today');
  // 일정이 있는 날(월 수입날 23일)은 그림, 고른 날 배경은 칠하지 않는다
  const payday = page.getByRole('button', { name: '10월 23일, 일정 1개' });
  await expect(payday.locator('.hg-cal__art img')).toHaveAttribute('src', /wallet/);
  await expect(page.locator('.hg-cal__day.is-selected')).toHaveCount(0);
  await axe(page);
});

test('옛 주소 /calendar/add(없앤 Y-07 전체 화면)는 달력으로', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-12-31 사용자 결정 ‘손가락으로 갈 수 없는 화면은 제대로 된 화면이 아님’: Ctrl+N·‘추가’ 메뉴로만 닿던 화면이라 없앰
  await page.goto('/calendar/add/a');
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(page.locator('.hg-cal__day')).toHaveCount(35);
});

test('날짜 시트: 빈 날은 바로 넣기, 그림·이름·금액 메모, 추가하면 달력에 나옴', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/calendar');
  await day(page, /^10월 14일/).click();
  // 2026-12-30 승인 시안: 보이는 제목은 “10/14(수)”, 시트 읽기 이름은 긴 꼴 그대로
  const sheet = page.getByRole('dialog', { name: '10월 14일 수요일' });
  await expect(sheet.locator('.hg-sheet__title [aria-hidden="true"]')).toHaveText('10/14(수)');
  // 금액이 비어 있으면 동전 그림 옆 “금액 메모”
  await expect(sheet.getByRole('button', { name: '금액 메모하기' })).toHaveText('금액 메모');
  // 날짜는 묻지 않는다(누른 날로 들어온다)
  await expect(sheet.getByRole('button', { name: /^언제예요/ })).toHaveCount(0);
  // 2026-12-28 사용자 결정 ‘매년 돌아와요는 그냥 기능 자체를 없애자’
  await expect(sheet.getByRole('switch', { name: '매년 돌아와요' })).toHaveCount(0);
  // 이름을 넣어야 추가할 수 있다
  await expect(sheet.getByRole('button', { name: '추가하기' })).toBeDisabled();
  await sheet.getByLabel('어떤 날이에요?').fill('집들이');
  await axe(page);
  await sheet.getByRole('button', { name: '추가하기' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(db.cares.at(-1)).toMatchObject({
    name: '집들이',
    date_rule: 'once',
    once_on: '2026-10-14',
    budget: 0,
  });
});

test('날짜 시트: 금액은 제목 줄 오른쪽 아이콘, 소제목과 그림 버튼', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/calendar');
  await day(page, /^10월 14일/).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('어떤 날이에요?').fill('어머니 생신');
  // 2026-12-28 사용자 결정 ‘금액 메모하기는 제목 줄 오른쪽 금액 아이콘으로’, ‘각 항목마다 소제목’
  await expect(sheet.getByRole('button', { name: '그림 바꾸기' })).toBeVisible();
  // 2026-12-30 승인 시안: 그림 버튼 오른쪽 아래 작은 원 안 연필
  await expect(sheet.locator('.hg-careart__btn .hg-careart__pencil')).toBeVisible();
  await expect(sheet.locator('.hg-form__qtitle', { hasText: '어떤 날이에요?' })).toBeVisible();
  await sheet.getByRole('button', { name: '금액 메모하기' }).click();
  await fillAmountSheet(page, 300_000);
  // 금액을 정하면 그 버튼에 금액이 보인다
  await expect(sheet.getByRole('button', { name: /금액 메모하기/ })).toContainText('300,000원');
  await expect(sheet.getByRole('button', { name: /금액 메모하기/ })).not.toContainText('금액 메모');
  await sheet.getByRole('button', { name: '추가하기' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(db.cares.at(-1)).toMatchObject({
    name: '어머니 생신',
    date_rule: 'once',
    once_on: '2026-10-14',
    budget: 300_000,
  });
});

test('날짜 시트: 일정이 있는 날은 그 날 목록, 줄을 누르면 같은 시트에서 고치고 지움', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.cares.push(care({ id: 'c-mom' }));
  await page.goto('/calendar');
  await day(page, /^10월 20일/).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText('어머니 생신');
  // 줄에는 ›가 없다(달력 밖으로 가지 않는다)
  await expect(sheet.locator('.hg-chevron')).toHaveCount(0);
  await sheet.locator('.hg-listrow', { hasText: '어머니 생신' }).click();
  const edit = page.getByRole('dialog');
  await expect(edit.getByLabel('어떤 날이에요?')).toHaveValue('어머니 생신');
  // 2026-12-28 사용자 결정 ‘누구 일정인지 구분’: 시트에서 주인을 고르고, ‘같이’면 두 사람 사진이 겹쳐 보인다
  await expect(edit.getByRole('radio', { name: '같이' })).toBeVisible();
  await edit.getByRole('radio', { name: '같이' }).click();
  // 2026-12-28 사용자 결정 ‘항목 지우기 제거’: 고치기 시트 안에는 지우기 글자 버튼이 없다
  await expect(edit.getByRole('button', { name: '일정 지우기' })).toHaveCount(0);
  // 2026-12-28 사용자 결정 ‘여기서도 이전 버튼’(앱 공통): 그 날 시트에서 들어왔으니 ‘이전’으로 돌아간다
  await edit.getByRole('button', { name: '이전' }).click();
  await expect(page.getByRole('dialog', { name: '10월 20일 화요일' })).toContainText('10/20(화)');
  await page.getByRole('dialog').locator('.hg-listrow', { hasText: '어머니 생신' }).click();
  await edit.getByLabel('어떤 날이에요?').fill('엄마 생신');
  await edit.getByRole('button', { name: '저장하기' }).click();
  await expect.poll(() => db.cares.find((x) => x.id === 'c-mom')?.name).toBe('엄마 생신');
  await expect.poll(() => db.cares.find((x) => x.id === 'c-mom')?.carer).toBe('together');
  // 지우기: 줄 오른쪽 ⋯ 메뉴 → ‘지우기’ → 확인창(2026-12-29 ‘⋯ 메뉴로 바꾸기’, 예전엔 늘 보이는 ✕)
  await day(page, /^10월 20일/).click();
  await expect(
    page.getByRole('dialog').getByRole('button', { name: '엄마 생신 지우기' }),
  ).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: '엄마 생신 메뉴' }).click();
  // 다른 ⋯ 메뉴와 같은 모양: ‘고치기’ / ‘지우기’ 글자만(아이콘 없음), 시트 본문이 스크롤되지 않는다(목록은 portal)
  await expect(page.getByRole('menuitem', { name: '고치기' })).toBeVisible();
  await expect(page.getByRole('menu').locator('.hg-ico')).toHaveCount(0);
  await page.getByRole('menuitem', { name: '지우기' }).click();
  await page
    .getByRole('alertdialog', { name: '엄마 생신을 지울까요?' })
    .getByRole('button', { name: '지울게요' })
    .click();
  await expect.poll(() => db.cares.find((x) => x.id === 'c-mom')?.deleted_at).not.toBeNull();
});

test('다가오는 일정: 가까운 다섯 줄, 날짜별 묶음, 어떤 줄도 누르지 않는다', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 같은 날(10월 20일) 일정 둘: 하나는 금액 메모, 하나는 금액 없음
  db.cares.push(care({ id: 'c-mom' }), care({ id: 'c-dad', name: '아버지 생신', budget: 0 }));
  await page.goto('/calendar');
  const list = page.getByRole('region', { name: '다가오는 일정' });
  await expect(list.locator('.hg-listrow').first()).toBeVisible();
  const n = await list.locator('.hg-listrow').count();
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThanOrEqual(5);
  await expect(list.getByRole('button')).toHaveCount(0);
  // 2026-12-29 사용자 결정: 달 머리(“10월”) 대신 날짜별 묶음
  await expect(list.getByRole('heading', { name: '10월', exact: true })).toHaveCount(0);
  const group = list.locator('.hg-cal__group', {
    // 2026-12-29 사용자 결정 ‘날짜 형식 다 10/20(화) 꼴로 통일’
    has: page.getByRole('heading', { name: /^10\/20\(화\)/ }),
  });
  await expect(group).toHaveCount(1);
  // 머리 왼쪽 날짜·요일, 오른쪽 D-day 한 번
  await expect(group.locator('.hg-cal__when')).toHaveText(/^10\/20\(화\)\s*D-13$/);
  await expect(group.locator('.hg-cal__dday')).toHaveCount(1);
  // 같은 날 일정은 한 묶음 안 두 줄, 줄에는 날짜·D-day를 다시 쓰지 않고 금액은 있을 때만
  await expect(group.locator('.hg-listrow')).toHaveCount(2);
  const mom = group.locator('.hg-listrow', { hasText: '어머니 생신' });
  await expect(mom.locator('.hg-listrow__sub')).toHaveText('300,000원');
  await expect(mom).not.toContainText('10월 20일');
  await expect(mom).not.toContainText('D-13');
  await expect(
    group.locator('.hg-listrow', { hasText: '아버지 생신' }).locator('.hg-listrow__sub'),
  ).toHaveCount(0);
  // 확인 목록 안내 일정은 2026-12-28에 없앴다
  await expect(list).not.toContainText('확인 목록');
  await axe(page);
});

// 2026-12-31 사용자 결정 “캘린더에서 보이는 공휴일 등 모든 일정들이 ‘다가오는 일정’에 같이 보이는 게 좋을듯”
test('다가오는 일정: 달력 칸에 보이는 공휴일·연휴도 월 수입날·경조사와 한 목록에, 연휴는 첫날 한 줄 + 기간', async ({
  page,
}) => {
  // 2027년 1월 20일: 설 연휴 2월 6~9일(대체공휴일 포함), 삼일절이 60일 안
  const NOW2 = new Date('2027-01-20T10:00:00+09:00');
  await page.clock.setFixedTime(NOW2);
  const db = await mockOnboarding(page, { now: NOW2 });
  seed(db);
  // 두 사람 월 수입날을 같은 날로(이름 없이 한 줄 “월 수입날”)
  if (db.partner) db.partner.payday = 25;
  db.holidays.push(
    { date: '2027-01-01', name: '신정', kind: 'holiday' },
    { date: '2027-02-06', name: '설날 연휴', kind: 'holiday' },
    { date: '2027-02-07', name: '설날', kind: 'holiday' },
    { date: '2027-02-08', name: '설날 연휴', kind: 'holiday' },
    { date: '2027-02-09', name: '대체공휴일(설날)', kind: 'holiday' },
    { date: '2027-03-01', name: '삼일절', kind: 'holiday' },
  );
  db.cares.push(care({ id: 'c-mom', month: 2, day: 20 }));
  await page.goto('/calendar');
  const list = page.getByRole('region', { name: '다가오는 일정' });
  await expect(list.locator('.hg-listrow').first()).toBeVisible();
  // 가까운 다섯 줄: 월 수입날, 설 연휴(한 줄), 어머니 생신, 월 수입날, 삼일절 — 날짜순, 지난 신정은 없음
  await expect(list.locator('.hg-listrow .hg-listrow__label')).toHaveText([
    '월 수입날',
    '설 연휴',
    '어머니 생신',
    '월 수입날',
    '삼일절',
  ]);
  await expect(list.locator('.hg-cal__when')).toHaveText([
    /^1\/25\(월\)\s*D-5$/,
    /^2\/6\(토\)\s*D-17$/,
    /^2\/20\(토\)\s*D-31$/,
    /^2\/25\(목\)\s*D-36$/,
    /^3\/1\(월\)\s*D-40$/,
  ]);
  // 연휴는 날마다 줄을 두지 않고 첫날 한 줄, 보조는 기간(앱 공통 날짜 꼴). 연휴 안 날짜(2/7~2/9) 묶음은 없음
  const seol = list.locator('.hg-listrow', { hasText: '설 연휴' });
  await expect(seol.locator('.hg-listrow__sub')).toHaveText('2/6(토)~2/9(화)');
  await expect(list.locator('.hg-listrow', { hasText: '설날' })).toHaveCount(0);
  await expect(list.locator('.hg-listrow', { hasText: '대체공휴일' })).toHaveCount(0);
  // 하루짜리 공휴일 줄의 보조는 그 날 시트와 같은 “공휴일”, 줄 앞에는 그 공휴일 그림(태극기)
  const samil = list.locator('.hg-listrow', { hasText: '삼일절' });
  await expect(samil.locator('.hg-listrow__sub')).toHaveText('공휴일');
  await expect(samil.locator('.hg-lead img').first()).toBeVisible();
  // 공휴일 줄도 누르지 않는 정보 줄
  await expect(list.getByRole('button')).toHaveCount(0);
  // 달력 칸도 같은 날을 가리킨다(연휴 첫날 칸은 공휴일 빨간 숫자)
  await page.getByRole('button', { name: '다음 달' }).first().click();
  await expect(page.getByRole('button', { name: /^2월 6일, 설날 연휴/ })).toHaveClass(/is-holiday/);
  await axe(page);
});

test('금융 일정: 캘린더에 금액을 메모한 일정만, 달마다 넘겨 보고 ‘이번 달’로 돌아옴', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 같은 날(10월 20일) 금액 메모 일정 둘 + 다른 날(10월 25일) 하나 + 금액 없는 일정(목록에 안 나옴)
  db.cares.push(
    care({ id: 'c-mom' }),
    care({ id: 'c-dad', name: '아버지 생신', budget: 1_200_000 }),
    care({ id: 'c-gift', name: '집들이 선물', day: 25, budget: 50_000 }),
    care({ id: 'c-free', name: '영화 보기', day: 20, budget: 0 }),
  );
  const checklistRequests: string[] = [];
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname;
    if (/\/(start_checklist|pay_checklist)$/.test(path)) checklistRequests.push(path);
  });
  await page.goto('/calendar');
  // 2026-12-29 사용자 결정: 좁은 창 머리 오른쪽은 동전 옆 “금융 일정” 글자, 넓은 창 제목 줄은 그림만
  const moneyBtn = page.getByRole('button', { name: '금융 일정 보기' }).locator('visible=true');
  if ((page.viewportSize()?.width ?? 1280) < 768) await expect(moneyBtn).toHaveText('금융 일정');
  else await expect(moneyBtn).toHaveText('');
  await page.getByRole('button', { name: '금융 일정 보기' }).first().click();
  await expect(page).toHaveURL(/\/calendar\/money$/);
  await expect(page.getByRole('heading', { name: '금융 일정' })).toBeVisible();
  // 2026-12-28 사용자 결정 ‘기능 분리 / 금융 일정에는 캘린더에 적히는 금액만’ + ‘달 별로 다 볼 수 있게’:
  // 그 달에 금액을 메모한 일정만, 달 머리 “10월 ⌄”로 달을 옮긴다(요일은 빼고 날짜 + 금액)
  await expect(page.getByRole('button', { name: /2026년 10월, 달 고르기/ })).toBeVisible();
  // 2026-12-30 승인 시안: ‘다가오는 일정’과 같은 날짜별 묶음(머리 날짜 + D-day 한 번), 줄 오른쪽은 금액
  const groups = page.locator('.hg-cal__groups--money .hg-cal__group');
  await expect(groups).toHaveCount(2);
  const same = groups.filter({ has: page.getByRole('heading', { name: /^10\/20\(화\)/ }) });
  await expect(same.locator('.hg-cal__when')).toHaveText(/^10\/20\(화\)\s*D-13$/);
  await expect(same.locator('.hg-cal__dday')).toHaveCount(1);
  // 같은 날 두 건은 한 묶음 안 두 줄, 순서 그대로, 금액 없는 일정은 빠짐
  await expect(same.locator('.hg-listrow')).toHaveCount(2);
  await expect(same.locator('.hg-listrow', { hasText: '영화 보기' })).toHaveCount(0);
  const mom = same.locator('.hg-listrow', { hasText: '어머니 생신' });
  const dad = same.locator('.hg-listrow', { hasText: '아버지 생신' });
  await expect(mom.locator('.hg-listrow__value')).toHaveText('300,000원');
  await expect(dad.locator('.hg-listrow__value')).toHaveText('1,200,000원');
  // 줄에는 날짜·D-day·보조 줄을 다시 쓰지 않고, 주인 사진은 이름 옆(값 칸이 아님)
  await expect(mom).not.toContainText('10/20');
  await expect(mom).not.toContainText('D-13');
  await expect(same.locator('.hg-listrow__sub')).toHaveCount(0);
  await expect(same.locator('.hg-listrow__value .hg-cal__who')).toHaveCount(0);
  await expect(mom.locator('.hg-listrow__label .hg-cal__name')).toHaveText('어머니 생신');
  const other = groups.nth(1);
  await expect(other.locator('.hg-cal__when')).toHaveText(/^10\/25\(일\)\s*D-18$/);
  await expect(other.locator('.hg-listrow__value')).toHaveText('50,000원');
  // 다른 달로 가면 ‘이번 달’ 버튼으로 돌아온다
  await goCalMonth(page, 2026, 11);
  await expect(page.locator('.hg-listrow')).toHaveCount(0);
  await page.getByRole('button', { name: '이번 달' }).click();
  await expect(page.locator('.hg-listrow', { hasText: '어머니 생신' })).toBeVisible();
  // 다른 탭의 날짜(자산 만기·사용할 곳 메모)와 월 수입날은 넣지 않는다
  await expect(page.locator('.hg-listrow', { hasText: '만기' })).toHaveCount(0);
  await expect(page.locator('.hg-listrow', { hasText: '월 수입날' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /어머니 생신/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /어머니 생신/ })).toHaveCount(0);
  await axe(page);
  expect(checklistRequests).toEqual([]);
  // ‹로 달력으로 돌아온다
  await page.getByRole('button', { name: '뒤로' }).locator('visible=true').first().click();
  await expect(page).toHaveURL(/\/calendar$/);
});

test('금융 일정이 하나도 없으면 고양이 빈 화면', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 금액을 메모한 일정이 하나도 없으면 빈 화면(자산 만기·월 수입날은 이 화면에 넣지 않는다, 2026-12-28)
  await page.goto('/calendar/money');
  await expect(page.getByText('아직 금융 일정이 없어요')).toBeVisible();
  await expect(page.locator('.hg-empty__art img').first()).toHaveAttribute('src', /empty-cat/);
  await axe(page);
});

test('공휴일: 빨간 숫자와 이름, 월 수입날이 쉬는 날이면 직전 영업일', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.holidays.push(
    { date: '2026-10-09', name: '한글날', kind: 'holiday' },
    { date: '2026-10-05', name: '대체공휴일(개천절)', kind: 'holiday' },
  );
  Object.assign(db.me, { payday: 10 });
  await page.goto('/calendar');
  const hangul = page.getByRole('button', { name: /^10월 9일, 한글날/ });
  await expect(hangul).toHaveClass(/is-holiday/);
  await hangul.click();
  await expect(page.getByRole('dialog')).toContainText('한글날');
  await page.keyboard.press('Escape');
  // 월급날 10일(토) → 9일 한글날 → 8일(목)
  await expect(page.getByRole('button', { name: '10월 8일, 일정 1개' })).toBeVisible();
});

test('달 이동: 머리 ‹ 10월 ›로 한 달씩, 달 이름으로 연·월 고르기, 다른 달이면 ‘이번 달’ 알약', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/calendar');
  await expect(page.getByRole('button', { name: '이번 달' })).toHaveCount(0);
  // 2026-12-29 사용자 결정 ‘12월 양옆으로 ‹ ›’: 한 달씩 넘기고 ‘이번 달’로 돌아온다
  await page.getByRole('button', { name: '다음 달' }).first().click();
  await expect(page.getByRole('region', { name: '2026년 11월' })).toBeVisible();
  await page.getByRole('button', { name: '이전 달' }).first().click();
  await expect(page.getByRole('region', { name: '2026년 10월' })).toBeVisible();
  await goCalMonth(page, 2027, 2);
  await expect(page.getByRole('region', { name: '2027년 2월' })).toBeVisible();
  // 2026-12-28 사용자 결정 ‘이번 달으로 통일’(예전 ‘오늘’)
  const today = page.getByRole('button', { name: '이번 달' });
  await expect(today).toBeVisible();
  await today.click();
  await expect(page.getByRole('region', { name: '2026년 10월' })).toBeVisible();
});
