import { test, expect, type Page } from '@playwright/test';
import { pickDate, setYearMonth } from './wheel';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding, mockRealtime } from './mocks';
import { expectAmount, fillAmount } from './form';

/** 추가 입구: 넓은 창은 제목 줄 버튼, 좁은 창은 화면 안 회색 ‘+ … 추가’ 줄(AddRow, 2026-11-09 + 버튼 대신) */
const addEntry = (page: Page, name: string) =>
  page
    .getByRole('button', { name, exact: true })
    .or(page.locator('.hg-addrow', { hasText: name.replace(/^\+\s*/, '') }))
    .locator('visible=true')
    .first();

// 캘린더(docs/spec/24-calendar.md, 재기획): 금융 일정과 경조사. 찬우(월급날 25일)와 합류한 예빈(10일)

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');
const shots = !!process.env.SHOTS;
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
/** Y-04 머리 “10월 ⌄”를 눌러 연·월 칸 시트에서 그 달로 이동(2026-11-27: 머리 ‹ ›는 없음) */
async function goCalMonth(page: Page, y: number, m: number) {
  await page.getByRole('button', { name: /, 달 고르기$/ }).click();
  const sheet = page.getByRole('dialog', { name: '연·월 고르기' });
  await setYearMonth(page, y, m);
  await sheet.getByRole('button', { name: `${y}년 ${m}월 보기` }).click();
  await expect(sheet).toHaveCount(0);
}
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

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

test('캘린더 첫 화면은 달력(Y-04): 아래 ‘다가오는 일정’ 60일 안 금융 일정, 누르면 해당 화면, 필터', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/calendar');
  // 2026-11-17 첫 화면 = 달력(예전 Y-01 일정 목록은 없앰). 옛 주소는 Y-04로
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(page.locator('.hg-cal__day').first()).toBeVisible();
  await page.goto('/calendar/list');
  await expect(page).toHaveURL(/\/calendar$/);
  await page.goto('/calendar/month');
  await expect(page).toHaveURL(/\/calendar$/);
  // 경조사가 없어도 빈 상태 카드와 둘째 추가 버튼은 없음(2026-11-15 3차 검토)
  await expect(page.locator('.hg-empty')).toHaveCount(0);
  // 경조사와 금융 일정은 “다가오는 일정” 한 목록, 오른쪽 D-day(2026-11-03)
  const money = page.getByRole('region', { name: '다가오는 일정' });
  // 월급날은 공동 확인 목록을 만드는 날 하나(2026-11-30 ADR 0011, 늦은 월급날 25일(일) → 23일(금)), 사람 이름 없음.
  // 월급날 확인 목록 20일(23일 앞 3일, 2026-11-14 R3), 만기 30일
  // (2026-12-17 ‘목표 금액·이미 모은 금액 없애기’로 저축·투자 기한 일정은 없앰)
  await expect(money.locator('.hg-list').getByRole('button').first()).toBeVisible();
  const rows = await money.locator('.hg-list').getByRole('button').allTextContents();
  expect(rows[0]).toContain('월 수입날 확인 목록');
  expect(rows[0]).toContain('D-13');
  expect(rows[1]).toContain('월 수입날');
  expect(rows[1]).toContain('25일이 일요일이라 23일 금요일로 앞당겼어요');
  expect(rows[1]).toContain('D-16');
  // 2026-12-28 사용자 결정 ‘다가오는 일정도 두 개 리스트만 남기기’: 가까운 둘만 보인다
  expect(rows).toHaveLength(2);
  const all = rows.join('|');
  expect(all).not.toContain('예빈 월 수입날');
  expect(all).not.toContain('찬우 월 수입날');
  expect(all).toContain('월 수입날 확인 목록');
  expect(all).not.toContain('여행 기한');
  expect(all).not.toContain('자동차 기한');
  await axe(page);

  await page.getByRole('tab', { name: '경조사·기념일', exact: true }).click();
  await expect(money.locator('.hg-list').getByRole('button')).toHaveCount(0);
  await page.getByRole('tab', { name: '금융 일정', exact: true }).click();
  await expect(page.locator('.hg-empty')).toHaveCount(0);
  // 2026-12-28 ‘두 줄만’: 가까운 둘만 보여서 그 뒤 일정(청년 적금 만기)은 목록에 없다
  await expect(
    page.getByRole('region', { name: '다가오는 일정' }).getByRole('button'),
  ).toHaveCount(2);
  // 줄을 누르면 그 화면으로(첫 줄 = 월 수입날 확인 목록 → 월급 탭)
  await page
    .getByRole('region', { name: '다가오는 일정' })
    .getByRole('button')
    .first()
    .click();
  await expect(page).toHaveURL(/\/salary$/);
});

test('달력(Y-04) 머리: 일정 추가 → Y-07(좁은 창은 고른 날 줄 아래 하나, 넓은 창 제목 줄), 이번 주 띠·‘달력 ›’ 링크는 없음', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/calendar');
  await expect(page.locator('.hg-week')).toHaveCount(0);
  await expect(page.getByRole('link', { name: '달력' })).toHaveCount(0);
  const add = addEntry(page, '+ 일정 추가');
  await expect(add).toBeVisible();
  // 2026-12-01: 추가는 한 자리뿐 — ‘다가오는 일정’ 머리에는 없음(고른 날 줄 아래로 합침)
  await expect(
    page.getByRole('region', { name: '다가오는 일정' }).getByRole('button', { name: '일정 추가' }),
  ).toHaveCount(0);
  if (info.project.name === 'narrow')
    await expect(
      page.locator('.hg-cal__agenda').getByRole('button', { name: '일정 추가' }),
    ).toBeVisible();
  await axe(page);
  await add.click();
  await expect(page).toHaveURL(/\/calendar\/add\/a$/);
});

test('달력(Y-04): 금융 일정 점, 확인 목록 안내 띠(→ W-02, W-05 화면은 2026-11-15 없앰), 고른 날 일정 → 화면, 달 넘기기', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/calendar');
  // 2026-11-04 대형 금융 앱 소비 달력형: 처음부터 한 달(그 달 주만, 10월은 5주), 처음 고른 날은 오늘
  await expect(page.locator('.hg-cal__day')).toHaveCount(35);
  await expect(page.getByRole('button', { name: '10월 7일' })).toHaveAttribute(
    'aria-current',
    'date',
  );
  await expect(page.getByRole('button', { name: '10월 7일' })).toHaveClass(/is-selected/);
  await expect(page.getByText('10월 7일 수요일')).toBeVisible();
  await expect(page.getByText('이 날은 일정이 없어요')).toBeVisible();
  // 칸 안 짧은 이름 글자는 없음(2026-11-24 K안): 일정 있는 날은 굵은 숫자 + 숫자 아래 20px 그림 칸(2026-12-18 그림 들어옴)
  const payday = page.getByRole('button', { name: '10월 23일, 일정 1개' });
  await expect(payday).toHaveClass(/is-event/);
  await expect(payday).toHaveText('23');
  await expect(page.locator('.hg-cal__short')).toHaveCount(0);
  // 월급날은 고정 그림 wallet(₩ 지폐)
  await expect(payday.locator('.hg-cal__art img')).toHaveAttribute('src', /wallet/);
  await expect(page.getByRole('button', { name: '오늘' })).toHaveCount(0);
  await axe(page);

  // 월급날 확인 목록 안내 기간(25일(일)이 23일(금)로 앞당겨지니 그 3일 전 20~22일, 2026-11-14 R3)은 칸 띠를 그리지 않음(2026-11-24 K안):
  // 칸은 그냥 숫자, 안내는 고른 날 줄과 ‘다가오는 일정’ 줄로만
  await expect(page.locator('.hg-cal__band')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '10월 22일', exact: true })).toHaveClass(
    /is-plain/,
  );
  await page.getByRole('button', { name: '10월 20일, 일정 1개' }).click();
  await page.getByRole('button', { name: /9월 월 수입날 확인 목록에 남은 게 있어요/ }).click();
  // 오늘(10월 7일)은 월급 탭 W-02로 감(W-05 화면은 2026-11-15 없앰)
  await expect(page).toHaveURL(/\/salary$/);
  await page.goto('/calendar');
  await page.getByRole('button', { name: '10월 23일, 일정 1개' }).click();
  await expect(page.getByText('10월 23일 금요일')).toBeVisible();
  await page
    .locator('.hg-cal__agenda')
    .getByRole('button', { name: /월 수입날/ })
    .click();
  await expect(page).toHaveURL(/\/salary$/);

  await page.goto('/calendar');
  await goCalMonth(page, 2026, 11);
  await expect(page.getByRole('region', { name: '2026년 11월' })).toBeVisible();
  // 다른 달이면 ‘오늘’로 돌아오기
  await expect(page.getByRole('button', { name: '오늘' })).toBeVisible();
  // 2026-12-17: 저축·투자 기한 일정이 없어 11월 30일에는 일정이 없다
  await expect(page.getByRole('button', { name: '11월 30일, 일정 1개' })).toHaveCount(0);
  // 경조사만 보면 금융 일정 점·띠 없음
  await page.getByRole('tab', { name: '경조사·기념일', exact: true }).click();
  await expect(page.getByRole('button', { name: '11월 30일' })).toBeVisible();
});

test('경조사 추가(Y-07): 이름 칩, 음력 매년, 명절은 날짜 건너뜀, 지난 날 안내, 달력에서 날짜 채움', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);

  await page.goto('/calendar');
  await addEntry(page, '+ 일정 추가').click();
  await expect(page.getByRole('heading', { name: '경조사 추가' })).toBeVisible();
  await expect(page.getByLabel('어떤 날이에요?')).toHaveAttribute('placeholder', '예: 어머니 생신');
  await axe(page);
  await page.getByRole('button', { name: '생일', exact: true }).click();
  await expect(page.getByLabel('어떤 날이에요?')).toHaveValue('생일');
  await page.getByLabel('어떤 날이에요?').fill('어머니 생신');
  await pickDate(page, '언제예요?', '2026-08-03', { lunar: true });
  await expect(page.getByRole('switch', { name: '매년 돌아와요' })).toBeChecked();
  await fillAmount(page, '쓸 금액을 메모해 둘까요?', 300_000);
  await axe(page);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page).toHaveURL(/\/calendar$/);
  expect(db.cares.at(-1)).toMatchObject({
    name: '어머니 생신',
    category: 'couple',
    kind: 'birthday',
    // 이름 칩 기본 그림 키가 같이 저장됨(2026-11-24 K안)
    art_key: 'cake',
    date_rule: 'lunar_yearly',
    month: 8,
    day: 3,
    budget: 300_000,
  });

  // 추석: 날짜를 채우고 건너뜀(날짜 섹션 없음), 금액은 안 적음
  await addEntry(page, '+ 일정 추가').click();
  await page.getByRole('button', { name: '추석', exact: true }).click();
  await expect(page.getByRole('radio', { name: '음력' })).toHaveCount(0);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page).toHaveURL(/\/calendar$/);
  expect(db.cares.at(-1)).toMatchObject({
    name: '추석',
    art_key: 'moon-stars',
    date_rule: 'lunar_yearly',
    month: 8,
    day: 15,
    budget: 0,
  });

  // 행사(한 번): 지난 날이면 안내 + 다음 꺼짐
  await addEntry(page, '+ 일정 추가').click();
  await page.getByRole('button', { name: '가족 행사', exact: true }).click();
  await page.getByLabel('어떤 날이에요?').fill('민지 결혼식');
  await expect(page.getByRole('switch', { name: '매년 돌아와요' })).not.toBeChecked();
  await pickDate(page, '언제예요?', '2026-09-01');
  // 지난 날(한 번): 빨간 오류 대신 회색 안내 + 주 버튼 글자가 ‘기록하기’(2026-11-24 구역 4)
  await expect(page.getByText('이미 지난 날이에요', { exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '기록으로 남기기' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '추가하기' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '기록하기' })).toBeEnabled();
  await pickDate(page, '언제예요?', '2026-11-21');
  await expect(page.getByText('이미 지난 날이에요', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page).toHaveURL(/\/calendar$/);
  expect(db.cares.at(-1)).toMatchObject({
    name: '민지 결혼식',
    kind: 'event',
    art_key: 'gift',
    date_rule: 'once',
    once_on: '2026-11-21',
  });

  // 달력에서 고른 날 → 날짜 채움
  await page.getByRole('button', { name: /^10월 30일/ }).click();
  await page.locator('.hg-cal__agenda').getByRole('button', { name: '일정 추가' }).click();
  await page.getByLabel('어떤 날이에요?').fill('집들이');
  await expect(
    page.getByRole('button', { name: /^언제예요\?, 2026년 10월 30일 \(금\)/ }),
  ).toBeVisible();
});

test('상세(Y-05)와 기록(Y-08): 7일 지난 날 기록하기(꺼내 쓰기 없음, ADR 0007), 수정, 지우기 확인창', async ({
  page,
}) => {
  const DAY = new Date('2026-10-14T20:00:00+09:00');
  await page.clock.setFixedTime(DAY);
  const db = await mockOnboarding(page, { now: DAY });
  seed(db);
  db.cares.push(
    care({
      id: 'c-wed',
      kind: 'event',
      name: '민지 결혼식',
      date_rule: 'once',
      month: null,
      day: null,
      once_on: '2026-10-05',
      budget: 100_000,
    }),
    care({ id: 'c-mom' }),
  );

  await page.goto('/calendar');
  // 기록할 날은 맨 위 회색 띠(2026-11-03)
  const overdue = page.getByRole('button', { name: /선물을 기록할 날이 1개 있어요/ });
  await expect(overdue).toContainText('민지 결혼식, 10월 5일');
  // 2026-12-28 사용자 결정 ‘달력에서 이 영역 제거’: 다음 경조사 D-day 카드는 없고 목록 줄로만 본다
  await expect(page.getByRole('region', { name: '다음 경조사' })).toHaveCount(0);
  const soon = page.getByRole('region', { name: '다가오는 일정' });
  await expect(soon).toContainText('D-6');
  await axe(page);

  await overdue.click();
  await expect(page.getByRole('heading', { name: '기록하기' })).toBeVisible();
  await expectAmount(page, '얼마 썼어요?', '100,000');
  // 2026-11-08 ‘목표에서 꺼내 쓰기’ 없앰(ADR 0007)
  await expect(page.getByRole('button', { name: '목표에서 꺼내 쓰기' })).toHaveCount(0);
  await axe(page);
  await page.getByRole('button', { name: '선물' }).click();
  await page.getByLabel('어떤 선물이에요?').fill('꽃');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(/\/calendar\/day\/c-wed$/);
  expect(db.careRecords.at(-1)).toMatchObject({
    care_day_id: 'c-wed',
    occurs_on: '2026-10-05',
    amount: 100_000,
    paid_from: 'personal',
    gift_name: '꽃',
  });
  // 한 번인 날을 기록하면 ‘지남’·‘기록하기’와 목록 ‘기록할 날’ 띠가 사라짐(2026-11-12 S9-01)
  await expect(page.getByRole('heading', { name: '민지 결혼식' })).toBeVisible();
  await expect(page.getByText(/^지남/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '기록하기' })).toHaveCount(0);
  await page.goto('/calendar');
  await expect(page.getByRole('region', { name: '다가오는 일정' })).toBeVisible();
  await expect(page.getByRole('button', { name: /기록할 날이/ })).toHaveCount(0);

  // 상세: 수정(이름), 지우기 → 확인창(2026-12-04 ‘확인창 기준’)
  await page.goto('/calendar/day/c-mom');
  await expect(page.getByRole('heading', { name: '어머니 생신' })).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: '경조사 메뉴' }).click();
  await page.getByRole('menuitem', { name: '수정' }).click();
  await expect(page.getByLabel('어떤 날이에요?')).toHaveValue('어머니 생신');
  await page.getByLabel('어떤 날이에요?').fill('엄마 생신');
  await expect(
    page.getByRole('button', { name: /^언제예요\?, 2026년 10월 20일 \(화\)/ }),
  ).toBeVisible();
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByRole('heading', { name: '엄마 생신' })).toBeVisible();
  expect(db.cares.find((x) => x.id === 'c-mom')).toMatchObject({
    name: '엄마 생신',
    month: 10,
    day: 20,
  });

  await page.getByRole('button', { name: '경조사 메뉴' }).click();
  await page.getByRole('menuitem', { name: '지우기' }).click();
  const del = page.getByRole('alertdialog', { name: '엄마 생신을 지울까요?' });
  await expect(del.getByText('휴지통에서 30일 안에 되살릴 수 있어요')).toBeVisible();
  // 묻기만 하고 그대로 두면 아무것도 지워지지 않음
  await del.getByRole('button', { name: '그대로 둘게요' }).click();
  await expect(page.getByRole('heading', { name: '엄마 생신' })).toBeVisible();
  await page.getByRole('button', { name: '경조사 메뉴' }).click();
  await page.getByRole('menuitem', { name: '지우기' }).click();
  await page
    .getByRole('alertdialog', { name: '엄마 생신을 지울까요?' })
    .getByRole('button', { name: '지울게요' })
    .click();
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(page.locator('.hg-toast')).toContainText('휴지통으로 옮겼어요');
  await expect(page.getByRole('button', { name: '되돌리기' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: '다가오는 일정' })).not.toContainText('엄마 생신');
});

test('기록 사진(Y-08c): 처음엔 사진 동의 → 형식·크기·10장 → 저장하면 기록 + 사진, 선물 기록(Y-09)에 미리보기', async ({
  page,
}) => {
  const DAY = new Date('2026-10-14T20:00:00+09:00');
  await page.clock.setFixedTime(DAY);
  const db = await mockOnboarding(page, { now: DAY });
  seed(db);
  db.cares.push(care({ id: 'c-mom', month: 10, day: 14 }));
  await page.goto('/calendar/day/c-mom/record?on=2026-10-14');
  await expect(page.getByRole('heading', { name: '기억하고 싶은 게 있나요?' })).toBeVisible();
  await expect(page.getByText('사진 10장까지, 한 장에 10MB 이하')).toBeVisible();
  const input = page.locator('.hg-attach input[type="file"]');
  await input.setInputFiles({ name: 'cake.png', mimeType: 'image/png', buffer: PNG });
  const consent = page.getByRole('region', { name: '사진을 저장해도 될까요?' });
  await expect(consent).toContainText('기록을 지우면 사진도 함께 지워져요');
  await axe(page);
  await consent.getByRole('button', { name: '동의할게요' }).click();
  await expect
    .poll(() => db.consents.at(-1))
    .toMatchObject({
      kind: 'photo',
      agreed: true,
      source: 'care_day_first',
    });
  await expect(page.getByRole('button', { name: 'cake.png 빼기' })).toBeVisible();

  await input.setInputFiles({
    name: 'big.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.alloc(11 * 1024 * 1024),
  });
  await expect(page.getByRole('alert')).toHaveText('10MB 이하 사진만 올릴 수 있어요');
  await input.setInputFiles({ name: 'a.gif', mimeType: 'image/gif', buffer: PNG });
  await expect(page.getByRole('alert')).toHaveText(
    '이 파일은 올릴 수 없어요. 사진 파일을 골라 주세요',
  );
  await input.setInputFiles(
    Array.from({ length: 10 }, (_, i) => ({
      name: `p${i}.png`,
      mimeType: 'image/png',
      buffer: PNG,
    })),
  );
  await expect(page.getByRole('alert')).toHaveText('사진은 10장까지 올릴 수 있어요');
  await expect(page.locator('.hg-photos__item')).toHaveCount(10);
  await page.getByRole('button', { name: 'cake.png 빼기' }).click();
  await expect(page.locator('.hg-photos__item')).toHaveCount(9);
  await axe(page);

  await page.getByLabel('메모').fill('케이크 맛있었어요');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(/\/calendar\/day\/c-mom$/);
  expect(db.careRecords.at(-1)).toMatchObject({ care_day_id: 'c-mom', memo: '케이크 맛있었어요' });
  const rid = String(db.careRecords.at(-1)?.id);
  expect((db.photos ?? []).filter((p) => p.care_record_id === rid)).toHaveLength(9);
  expect((db.photos ?? []).every((p) => /^r\/[0-9a-f-]{36}\.jpg$/.test(p.path))).toBe(true);

  await page.goto('/calendar/gifts');
  await expect(page.getByText(/사진 9장/)).toBeVisible();
  await expect(page.locator('.hg-thumb img')).toBeVisible();
  await axe(page);
});

test('공휴일: 빨간 숫자와 이름, 설·추석 연휴 띠, 월 수입날이 쉬는 날이면 직전 영업일(끄면 그대로)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.holidays.push(
    { date: '2026-09-24', name: '추석 연휴', kind: 'holiday' },
    { date: '2026-09-25', name: '추석', kind: 'holiday' },
    { date: '2026-09-26', name: '추석 연휴', kind: 'holiday' },
    { date: '2026-10-03', name: '개천절', kind: 'holiday' },
    { date: '2026-10-05', name: '대체공휴일(개천절)', kind: 'substitute' },
    { date: '2026-10-09', name: '한글날', kind: 'holiday' },
  );
  // 월급날 일정은 공동 확인 목록을 만드는 날 하나(2026-11-30 ADR 0011): 여기서는 10일
  db.me.payday = 10;

  await page.goto('/calendar');
  const hangul = page.getByRole('button', { name: '10월 9일, 한글날' });
  await expect(hangul).toHaveClass(/is-holiday/);
  // 이름은 칸에 쓰지 않고 고른 날 목록에만(2026-11-24 K안)
  await expect(hangul).toHaveText('9');
  await hangul.click();
  await expect(page.locator('.hg-cal__agenda .hg-listrow__label').first()).toHaveText('한글날');
  await expect(page.getByRole('button', { name: '10월 5일, 대체공휴일(개천절)' })).toHaveClass(
    /is-holiday/,
  );
  await expect(page.getByRole('button', { name: /^10월 6일/ })).not.toHaveClass(/is-holiday/);
  // 월급날 10일(토) → 9일 한글날 → 8일(목)
  await page.getByRole('button', { name: '10월 8일, 일정 1개' }).click();
  await expect(
    page.locator('.hg-cal__agenda').getByRole('button', { name: /^월 수입날(?! 확인)/ }),
  ).toBeVisible();
  await axe(page);

  // 9월: 추석 연휴는 칸 바탕 없이 달 머리 요약 줄 맨 앞 글자로(2026-11-26), 고른 날 목록 맨 위에 이름
  await goCalMonth(page, 2026, 9);
  const chuseok = page.getByRole('button', { name: /^9월 25일, 추석/ });
  await expect(chuseok).not.toHaveClass(/is-festive/);
  await expect(page.locator('.hg-cal__summary .hg-cal__streak')).toHaveText('추석 연휴 24~26일');
  await chuseok.click();
  await expect(page.locator('.hg-cal__agenda .hg-listrow__label').first()).toHaveText('추석');
  await axe(page);

  // 앞당기기 끄면 10일 그대로
  (db.space as Record<string, unknown>).holiday_shift = false;
  await page.goto('/calendar');
  const up = page.getByRole('region', { name: '다가오는 일정' });
  await expect(up.getByRole('button', { name: /^월 수입날(?! 확인)/ }).first()).toContainText(
    '10월 10일',
  );
});

test('2026-11-04 사용성: 달력은 보던 날 기억, Y-05 그날엔 ‘다녀왔어요’ 주 버튼, 목록은 달 머리', async ({
  page,
}) => {
  const DAY = new Date('2026-10-20T10:00:00+09:00');
  await page.clock.setFixedTime(DAY);
  const db = await mockOnboarding(page, { now: DAY });
  seed(db);
  db.cares.push(care({ id: 'c-mom' }));
  await page.goto('/calendar');
  await expect(page.getByRole('heading', { name: '10월', exact: true })).toBeVisible();
  // 2026-12-28 ‘두 줄만’: 가까운 둘이 모두 10월이라 11월 묶음은 없다
  await expect(page.getByRole('heading', { name: '11월', exact: true })).toHaveCount(0);

  await page.goto('/calendar');
  await goCalMonth(page, 2026, 11);
  // 2026-12-17: 저축·투자 기한 일정이 없어져 일정이 있는 날로 본다(11월 25일 월 수입날)
  await page.getByRole('button', { name: /^11월 25일/ }).click();
  // 고른 날 머리가 뜬 뒤에 누른다(바로 누르면 아직 손이 안 붙어 눌러도 안 움직임)
  await expect(page.getByRole('heading', { name: '11월 25일 수요일' })).toBeVisible();
  await page
    .locator('.hg-cal__agenda')
    .getByRole('button', { name: /월 수입날/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/salary$/);
  await page.goBack();
  await expect(page.getByRole('heading', { name: '11월 25일 수요일' })).toBeVisible();

  await page.goto('/calendar/day/c-mom');
  const status = page.getByRole('radiogroup', { name: '준비 상황' });
  await expect(status.getByRole('radio')).toHaveCount(2);
  await expect(page.getByRole('button', { name: '다녀왔어요' })).toBeVisible();
  // 미리 알림은 체크 목록
  const alerts = page.getByRole('group', { name: '미리 알림' });
  await expect(alerts.getByRole('checkbox', { name: '30일 전' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await alerts.getByRole('checkbox', { name: '14일 전' }).click();
  await expect
    .poll(() => (db.cares.find((x) => x.id === 'c-mom') as { alerts: number[] }).alerts)
    .toContain(14);
  await expect(page.getByLabel('메모')).toHaveAttribute(
    'placeholder',
    '예: 무릎이 안 좋으시다고 하셨음',
  );
  await axe(page);
});

test('QA 9구간: 고치기 Toast(2026-12-04 되돌리기 없음), 월 수입날 → 공동 체크리스트, 맨 위 확인 목록 띠 없음(D1)', async ({
  page,
}) => {
  // 10월 22일 = 월급날 확인 목록 안내 기간(앞당긴 23일 앞 20~22일, 2026-11-14 R3)
  const DAY = new Date('2026-10-22T10:00:00+09:00');
  await page.clock.setFixedTime(DAY);
  const db = await mockOnboarding(page, { now: DAY });
  seed(db);
  db.cares.push(care({ id: 'c-mom', month: 11, day: 3 }));

  await page.goto('/calendar');
  const list = page.getByRole('region', { name: '다가오는 일정' });
  // 이번 안내는 20일에 시작했고(지난 일정), 다음 달 것은 그 월급의 손 줄이 생긴 뒤에만 보임(2026-11-15)
  await expect(list.getByRole('button', { name: /월 수입날 확인 목록/ })).toHaveCount(0);
  await expect(list.getByRole('button', { name: /^월 수입날(?! 확인)/ }).first()).toBeVisible();
  await expect(page.locator('.hg-banner')).toHaveCount(0);
  // 2026-12-01: ‘다가오는 일정’ 묶음에는 추가 버튼이 없음(넓은 창 제목 줄 ‘+ 일정 추가’,
  // 좁은 창은 고른 날 줄 아래 하나. 예전 S9-11은 좁은 창에서 이 묶음 머리에 하나였음)
  await expect(list.locator('.hg-addrow').locator('visible=true')).toHaveCount(0);
  // 2026-11-30 ADR 0011: 사람마다 월급날 일정·사람 탭은 없음, 공동 체크리스트 W-02로
  await list
    .getByRole('button', { name: /^월 수입날(?! 확인)/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/salary$/);

  // 2026-12-04 사용자 결정 ‘확인창 기준’: 값 수정은 되돌리기 없이 그냥 저장.
  // Y-05 준비 상황 → “고쳤어요”(되돌리기 버튼 없음)
  await page.goto('/calendar/day/c-mom');
  await page.getByRole('radio', { name: '준비 중', exact: true }).click();
  await expect(page.getByText('고쳤어요')).toBeVisible();
  await expect.poll(() => db.cares.find((x) => x.id === 'c-mom')?.status).toBe('preparing');
  await expect(page.getByRole('button', { name: '되돌리기' })).toHaveCount(0);

  // 미리 알림 끄기
  await page.getByRole('checkbox', { name: '7일 전' }).click();
  await expect.poll(() => db.cares.find((x) => x.id === 'c-mom')?.alerts).toEqual([30]);

  // 메모
  await page.getByLabel('메모').fill('케이크 예약');
  await page.getByLabel('메모').blur();
  await expect.poll(() => db.cares.find((x) => x.id === 'c-mom')?.memo).toBe('케이크 예약');

  // 금액 메모 → 상세로 돌아와 Toast
  await page.getByRole('button', { name: /금액 메모/ }).click();
  await page.getByLabel('쓸 금액을 메모해 둘까요?').fill('500000');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByText('고쳤어요')).toBeVisible();
  await expect.poll(() => db.cares.find((x) => x.id === 'c-mom')?.budget).toBe(500_000);
  await expect(page.getByRole('button', { name: '되돌리기' })).toHaveCount(0);
  await axe(page);
});

test('QA 9구간: Y-07d 건너뛰기도 같은 날 확인(S9-09), 못 불러오면 오류 카드 + 다시 시도(S9-02)', async ({
  page,
}) => {
  // 못 불러옴은 쿼리 재시도(3번)가 끝난 뒤라 두 화면이면 30초를 넘음
  test.setTimeout(90_000);
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.cares.push(
    care({
      id: 'c-chu',
      kind: 'chuseok',
      name: '추석',
      date_rule: 'lunar_yearly',
      month: 8,
      day: 15,
    }),
  );

  await page.goto('/calendar');
  await addEntry(page, '+ 일정 추가').click();
  await page.getByRole('button', { name: '추석', exact: true }).click();
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page.getByText('같은 날이 있어요. 그래도 추가할까요?')).toBeVisible();
  expect(db.cares).toHaveLength(1);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page).toHaveURL(/\/calendar$/);
  expect(db.cares).toHaveLength(2);

  let fail = true;
  await page.route('**/rest/v1/care_day?*', (route) =>
    fail && route.request().method() === 'GET'
      ? route.fulfill({ status: 500, body: '{}' })
      : route.fallback(),
  );
  await page.goto('/calendar/day/c-chu');
  await expect(page.getByText('잠시 문제가 생겼어요')).toBeVisible({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/calendar\/day\/c-chu$/);
  await axe(page);
  fail = false;
  await page.getByRole('button', { name: '다시 시도' }).click();
  await expect(page.getByRole('heading', { name: '추석' })).toBeVisible();

  fail = true;
  await page.goto('/calendar');
  await expect(page.getByText('잠시 문제가 생겼어요')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.hg-empty')).toHaveCount(0);
  fail = false;
  await page.getByRole('button', { name: '다시 시도' }).click();
  // 다시 받아 오면 달력과 ‘다가오는 일정’이 그대로 보인다
  // (예전에는 ‘다음 경조사’ 카드의 추석으로 봤는데, 그 카드는 2026-12-28에 없앴다)
  await expect(page.getByRole('region', { name: '다가오는 일정' })).toBeVisible();
  await expect(page.locator('.hg-cal__agenda')).toBeVisible();
});

test('Realtime: 상대가 경조사를 넣거나 기록하면 목록이 바로 바뀜(S9-03)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const rt = await mockRealtime(page);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/calendar');
  await expect(page.getByRole('region', { name: '다가오는 일정' })).toBeVisible();
  await expect.poll(() => rt.subscribed('care_day')).toBeGreaterThan(0);
  await expect.poll(() => rt.subscribed('care_record')).toBeGreaterThan(0);
  // 2026-12-28 ‘두 줄만’: 금융 일정이 더 가까우니 경조사 보기로 바꿔서 본다
  await page.getByRole('tab', { name: '경조사·기념일', exact: true }).click();
  db.cares.push(care({ id: 'c-y', name: '할머니 생신', month: 10, day: 30, created_by: 'yebin' }));
  rt.emit('care_day', 'INSERT', { id: 'c-y', space_id: 'space-1' });
  await expect(page.getByRole('region', { name: '다가오는 일정' })).toContainText('할머니 생신');
});

test('달력 시트(Y-07, 2026-11-24): 날짜는 한 줄 → 시트 → 날 고르기, ⌄로 연 이동, 키보드, 음력, 휠은 펼쳐 두지 않음', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/calendar');
  await addEntry(page, '+ 일정 추가').click();
  await page.getByLabel('어떤 날이에요?').fill('어머니 생신');
  // 폼 안에는 휠·격자가 없고 날짜 한 줄(처음 값 오늘, 보조 ‘양력’)
  await expect(page.getByRole('spinbutton')).toHaveCount(0);
  const line = page.getByRole('button', { name: /^언제예요\?, 2026년 10월 7일 \(수\), 양력/ });
  await expect(line).toBeVisible();
  await line.click();
  const sheet = page.getByRole('dialog', { name: '언제예요?' });
  await expect(sheet.getByRole('button', { name: /연·월 고르기/ })).toHaveAttribute(
    'aria-label',
    '2026년 10월, 연·월 고르기',
  );
  await expect(sheet.getByRole('gridcell', { name: /^2026년 10월 7일/ })).toHaveAttribute(
    'aria-current',
    'date',
  );
  await axe(page);
  // 날 고르기 전엔 이미 고른 오늘이 선택돼 있고, 키보드: ←→ 하루, ↑↓ 한 주, Enter 고름
  await sheet.getByRole('gridcell', { name: /^2026년 10월 7일/ }).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(sheet.getByRole('gridcell', { name: /^2026년 10월 15일/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(sheet.getByRole('button', { name: '10월 15일 (목) 선택' })).toBeVisible();
  // ⌄ 연·월 칸(연도 ‹ › + 12개월)으로 먼 달 이동 → 다시 격자
  await sheet.getByRole('button', { name: /연·월 고르기/ }).click();
  await setYearMonth(page, 2029, 3);
  await sheet.getByRole('button', { name: '2029년 3월 보기' }).click();
  await expect(sheet.getByRole('grid', { name: '2029년 3월' })).toBeVisible();
  await sheet.getByRole('gridcell', { name: /^2029년 3월 20일/ }).click();
  await sheet.getByRole('button', { name: '3월 20일 (화) 선택' }).click();
  await expect(sheet).toBeHidden();
  await expect(
    page.getByRole('button', { name: /^언제예요\?, 2029년 3월 20일 \(화\), 양력/ }),
  ).toBeVisible();
  // 음력: 시트 맨 위에서 고르면 줄 보조가 ‘음력’
  await pickDate(page, '언제예요?', '2026-08-15', { lunar: true });
  await expect(
    page.getByRole('button', { name: /^언제예요\?, 2026년 8월 15일 \(.\), 음력/ }),
  ).toBeVisible();
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page).toHaveURL(/\/calendar$/);
  expect(db.cares.at(-1)).toMatchObject({ date_rule: 'lunar_yearly', month: 8, day: 15 });
});

test('경조사 추가(Y-07) 이름 칩: 결혼했어요·준비 중이면 ‘결혼기념일’, 아니면 맨 앞 ‘연애를 시작한 날’(2026-11-24 구역 4)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/calendar/add/a');
  const chips = page.getByRole('group', { name: '이름 고르기' });
  await expect(chips.getByRole('button', { name: '결혼기념일' })).toBeVisible();
  await expect(chips.getByRole('button', { name: '연애를 시작한 날' })).toHaveCount(0);
  Object.assign(db.space as object, { marriage_status: 'dating' });
  await page.goto('/calendar/add/a');
  await expect(chips.getByRole('button', { name: '결혼기념일' })).toHaveCount(0);
  await expect(chips.getByRole('button').first()).toHaveText('연애를 시작한 날');
  await chips.getByRole('button', { name: '연애를 시작한 날' }).click();
  await expect(page.getByLabel('어떤 날이에요?')).toHaveValue('연애를 시작한 날');
  await expect(page.getByRole('switch', { name: '매년 돌아와요' })).toBeChecked();
  await axe(page);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page).toHaveURL(/\/calendar$/);
  expect(db.cares.at(-1)).toMatchObject({ name: '연애를 시작한 날', kind: 'dating_anniversary' });
});

test('상세(Y-05): 기록을 마친 회차는 요약 + 기록 고치기, 지남·그날은 아래 고정 주 버튼 하나(2026-11-24 구역 4)', async ({
  page,
}) => {
  const DAY = new Date('2026-10-14T20:00:00+09:00');
  await page.clock.setFixedTime(DAY);
  const db = await mockOnboarding(page, { now: DAY });
  seed(db);
  db.cares.push(
    care({
      id: 'c-wed',
      kind: 'event',
      name: '민지 결혼식',
      date_rule: 'once',
      month: null,
      day: null,
      once_on: '2026-10-05',
      budget: 100_000,
    }),
    care({
      id: 'c-done',
      kind: 'event',
      name: '지후 돌잔치',
      date_rule: 'once',
      month: null,
      day: null,
      once_on: '2026-10-10',
      budget: 50_000,
    }),
  );
  db.careRecords.push({
    id: 'rec-x',
    care_day_id: 'c-done',
    member_id: null,
    occurs_on: '2026-10-10',
    amount: 50_000,
    paid_from: 'personal',
    gifts: ['cash', 'gift'],
    gift_name: '아기 옷',
    memo: '케이크 같이 먹었어요',
    deleted_at: null,
  });

  // 지남: 화면 중간 버튼 없이 아래 고정 주 버튼 “기록하기” 하나
  await page.goto('/calendar/day/c-wed');
  await expect(page.getByText('지남, 10월 5일')).toBeVisible();
  await expect(page.getByRole('button', { name: '기록하기' })).toHaveCount(1);
  await expect(
    page.locator('.hg-stickybar').getByRole('button', { name: '기록하기' }),
  ).toBeVisible();
  await axe(page);

  // 기록을 마친 회차: 준비 상황·‘다녀왔어요’ 없음, 기록 요약 + 기록 고치기
  await page.goto('/calendar/day/c-done');
  await expect(page.getByRole('radiogroup', { name: '준비 상황' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '다녀왔어요' })).toHaveCount(0);
  const sum = page.getByRole('region', { name: '기록' });
  await expect(sum).toContainText('쓴 돈');
  await expect(sum).toContainText('50,000원');
  await expect(sum).toContainText('현금, 아기 옷');
  await expect(sum).toContainText('케이크 같이 먹었어요');
  await axe(page);
  await page.getByRole('button', { name: '기록 고치기' }).click();
  await expect(page.getByRole('heading', { name: '기록 고치기' })).toBeVisible();
  await expectAmount(page, '얼마 썼어요?', '50,000');
  await expect(page.getByLabel('어떤 선물이에요?')).toHaveValue('아기 옷');
  await page.getByLabel('메모', { exact: true }).fill('모두 즐거웠어요');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(/\/calendar\/day\/c-done$/);
  expect(db.careRecords.find((r) => r.id === 'rec-x')).toMatchObject({ memo: '모두 즐거웠어요' });
  expect(db.careRecords).toHaveLength(1);
});

// ── 2026-11-24 K안(한국 금융 앱 달력형) ──────────────────────────────────────────────

test('달력 K안: 머리 ‹ 10월 ›, 요약 줄, 모든 칸 높이 같음, 칸 숫자 상태, 고른 날 머리 + 음력, 칸·줄 앞 그림', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.cares.push(
    care({ id: 'c-mom', name: '어머니 생신', month: 10, day: 20, budget: 300_000 }),
    care({
      id: 'c-friend',
      name: '친구 집들이',
      kind: 'event',
      month: 10,
      day: 12,
      budget: 50_000,
    }),
    care({ id: 'c-past', name: '지난 모임', month: 10, day: 2, budget: 0 }),
  );
  await page.goto('/calendar');
  // 머리 왼쪽 ‹ 10월 ›(2026-11-27 달 넘기기 C안, ⌄ 없음), 올해라 연도는 없음. 오늘이 든 달이라 ‘오늘’ 버튼 없음
  const head = page.getByRole('button', { name: '2026년 10월, 달 고르기' });
  await expect(head).toHaveText('10월');
  await expect(page.getByRole('button', { name: '오늘' })).toHaveCount(0);
  // 요약 한 줄: 그 달 경조사 수 + 금액 메모 합(35만 원이 아니라 30 + 5 = 35만, 금액 0은 합에 영향 없음)
  await expect(page.locator('.hg-cal__summary')).toHaveText('경조사 3개(350,000원 예상)');
  // 모든 칸 높이가 같음(그림이 없어도 줄이 흐트러지지 않음)
  const heights = await page
    .locator('button.hg-cal__day')
    .evaluateAll((els) => [
      ...new Set(els.map((e) => Math.round(e.getBoundingClientRect().height))),
    ]);
  expect(heights).toHaveLength(1);
  // 2026-12-18 캘린더 그림 18장이 들어와 칸마다 첫 일정 그림(경조사 먼저): 직접 정하기(그림 키 없음)·가족 행사 모두 기본 gift.
  // 그림 칸은 20px, 그림이 들어와도 칸 높이는 위에서 본 대로 모두 같음
  const cellArt = (label: RegExp) =>
    page.getByRole('button', { name: label }).locator('.hg-cal__art img');
  await expect(cellArt(/^10월 20일/)).toHaveAttribute('src', /gift/);
  await expect(cellArt(/^10월 12일/)).toHaveAttribute('src', /gift/);
  const artBox = await cellArt(/^10월 12일/).boundingBox();
  expect(Math.round(artBox?.width ?? 0)).toBe(20);
  expect(await cellArt(/^10월 12일/).getAttribute('alt')).toBe('');
  // 칸 숫자 상태: 일정 있는 날 굵게, 일정 없는 지난 날 stone, 오늘 오렌지, 고른 날 회색 판(오늘을 처음 고름)
  const num = (label: RegExp) => page.getByRole('button', { name: label }).locator('.hg-cal__num');
  await expect(page.getByRole('button', { name: /^10월 12일/ })).toHaveClass(/is-event/);
  expect(await num(/^10월 12일/).evaluate((e) => getComputedStyle(e).fontWeight)).toBe('700');
  await expect(page.getByRole('button', { name: /^10월 3일/ })).toHaveClass(/is-past/);
  await expect(page.getByRole('button', { name: /^10월 15일/ })).toHaveClass(/is-plain/);
  expect(await num(/^10월 15일/).evaluate((e) => getComputedStyle(e).fontWeight)).toBe('400');
  const today = page.getByRole('button', { name: /^10월 7일/ });
  await expect(today).toHaveClass(/is-today/);
  await expect(today).toHaveClass(/is-selected/);
  expect(await today.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe(
    'rgba(0, 0, 0, 0)',
  );
  // 고른 날 머리 “10월 7일 수요일” + 보조 음력
  await page.getByRole('button', { name: /^10월 12일/ }).click();
  await expect(page.locator('.hg-cal__date b')).toHaveText('10월 12일 월요일');
  await expect(page.locator('.hg-cal__date span')).toHaveText(/^음력 \d+월 \d+일$/);
  // 2026-11-27 강약 기준 2차: 고른 날 머리 15/700(다음 경조사 D-day 상자는 2026-12-28에 없앰)
  await expect(page.locator('.hg-cal__date b')).toHaveCSS('font-size', '15px');
  await expect(page.getByRole('region', { name: '다음 경조사' })).toHaveCount(0);
  await expect(page.locator('.hg-cal__giftlink .hg-listrow__label')).toHaveCSS('font-size', '15px');
  // 줄 앞 그림 칸(Lead 32px, 판 없음)도 같은 그림(2026-12-18): 친구 집들이 → gift
  const agendaLead = page.locator('.hg-cal__agenda .hg-list:not(.hg-cal__add) .hg-lead');
  await expect(agendaLead).toHaveCount(1);
  await expect(agendaLead).toHaveClass(/hg-lead--art/);
  await expect(agendaLead.locator('img')).toHaveAttribute('src', /gift/);
  await axe(page);

  // 요약 줄: ‘금융 일정’ 필터는 금융 일정 수, 경조사가 0개면 줄 없음
  await page.getByRole('tab', { name: '금융 일정', exact: true }).click();
  await expect(page.locator('.hg-cal__summary')).toHaveText(/^금융 일정 \d+개$/);
  await page.getByRole('tab', { name: '경조사·기념일', exact: true }).click();
  await expect(page.locator('.hg-cal__summary')).toHaveText('경조사 3개(350,000원 예상)');
  await goCalMonth(page, 2026, 11);
  await expect(page.locator('.hg-cal__summary')).toHaveCount(0);
});

test('달력 K안: 금액 메모가 없으면 “경조사 2개”만', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.cares.push(
    care({ id: 'c-a', name: '모임 하나', month: 10, day: 20, budget: 0 }),
    care({ id: 'c-b', name: '모임 둘', month: 10, day: 21, budget: 0 }),
  );
  await page.goto('/calendar');
  await expect(page.locator('.hg-cal__summary')).toHaveText('경조사 2개');
});

test('달력 K안: 손잡이로 한 주로 접고 펴기(누르기·키보드·끌기), 보던 상태 기억, 동작 줄이기면 전환 없음', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/calendar');
  const handle = page.getByRole('button', { name: '한 주만 보기' });
  await expect(handle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.hg-cal__week.is-hidden')).toHaveCount(0);
  // 접으면 고른 날(10월 7일)이 든 주만 보임. 10월은 5주
  await handle.click();
  const unfold = page.getByRole('button', { name: '한 달 모두 보기' });
  await expect(unfold).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.hg-cal__week.is-hidden')).toHaveCount(4);
  await expect(
    page.locator('.hg-cal__week:not(.is-hidden)').getByRole('button', { name: /^10월 7일/ }),
  ).toBeVisible();
  // 접힌 주 안에서 다른 날을 고르면 그 날 일정이 아래에 나옴(보이는 주는 그대로)
  await page.getByRole('button', { name: /^10월 9일/ }).click();
  await expect(page.locator('.hg-cal__date b')).toHaveText('10월 9일 금요일');
  // 갔다 와도 접힌 채(앱을 쓰는 동안만 기억)
  await page.locator('.hg-cal__agenda').getByRole('button', { name: '일정 추가' }).click();
  await expect(page.getByRole('heading', { name: '경조사 추가' })).toBeVisible();
  await page.getByRole('button', { name: '뒤로' }).first().click();
  await expect(page.getByRole('button', { name: '한 달 모두 보기' })).toBeVisible();
  await expect(page.locator('.hg-cal__week.is-hidden')).toHaveCount(4);
  await axe(page);
  // 키보드: 손잡이에 포커스 + Enter로 펴기
  await page.getByRole('button', { name: '한 달 모두 보기' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: '한 주만 보기' })).toBeVisible();
  await expect(page.locator('.hg-cal__week.is-hidden')).toHaveCount(0);
  // 끌기: 위로 끌면 접고, 아래로 끌면 폄(전환이 끝나 손잡이 자리가 멈춘 뒤에)
  const settle = () =>
    page.evaluate(() =>
      Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))),
    );
  await settle();
  const box = await page.getByRole('button', { name: '한 주만 보기' }).boundingBox();
  if (!box) throw new Error('손잡이 없음');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx, cy - 40, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('.hg-cal__week.is-hidden')).toHaveCount(4);
  await settle();
  const box2 = await page.getByRole('button', { name: '한 달 모두 보기' }).boundingBox();
  if (!box2) throw new Error('손잡이 없음');
  await page.mouse.move(box2.x + box2.width / 2, box2.y + 10);
  await page.mouse.down();
  await page.mouse.move(box2.x + box2.width / 2, box2.y + 60, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('.hg-cal__week.is-hidden')).toHaveCount(0);
  // 동작 줄이기: 접고 펴는 전환 없음
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(
    await page
      .locator('.hg-cal__week')
      .first()
      .evaluate((e) => getComputedStyle(e).transitionDuration),
  ).toBe('0s');
});

test('달력 머리 “10월 ⌄”: 달 이름 → 연·월 칸으로 이동, 다른 해는 “2027년 2월” + ‘오늘’', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/calendar');
  await page.getByRole('button', { name: '2026년 10월, 달 고르기' }).click();
  const sheet = page.getByRole('dialog', { name: '연·월 고르기' });
  await expect(sheet).toBeVisible();
  await axe(page);
  await setYearMonth(page, 2027, 2);
  await sheet.getByRole('button', { name: '2027년 2월 보기' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('button', { name: '2027년 2월, 달 고르기' })).toHaveText(
    '2027년 2월',
  );
  await expect(page.getByRole('region', { name: '2027년 2월' })).toBeVisible();
  // 다른 달은 그 달 1일을 고름 + ‘오늘’
  await expect(page.locator('.hg-cal__date b')).toHaveText('2월 1일 월요일');
  await page.getByRole('button', { name: '오늘', exact: true }).click();
  await expect(page.getByRole('button', { name: '2026년 10월, 달 고르기' })).toHaveText('10월');
  await expect(page.getByRole('button', { name: '오늘', exact: true })).toHaveCount(0);
  // ‘오늘’은 이번 달 + 오늘 날짜를 고름
  await expect(page.locator('.hg-cal__date b')).toHaveText('10월 7일 수요일');
});

test('달력 머리 “10월 ⌄” (2026-11-27): ‹ › 없음, ⌄ 누르는 칸 44, ‘오늘’은 다른 달에만 작은 알약(28, 13/700, 누르는 칸 44), 누르면 이번 달 + 오늘', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/calendar');
  const head = page.locator('.hg-cal__head');
  // 이전·다음 달 ‹ ›는 없음
  await expect(page.getByRole('button', { name: '이전 달' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '다음 달' })).toHaveCount(0);
  await expect(head.locator('.hg-chevnav, .hg-iconbtn')).toHaveCount(0);
  // 달 이름 + 아래 꺾쇠 ⌄ 한 버튼, 누르는 칸 높이 44
  const month = head.getByRole('button', { name: '2026년 10월, 달 고르기' });
  await expect(month).toHaveText('10월');
  await expect(month.locator('.hg-ico--chevron-down')).toHaveCount(1);
  expect(Math.round((await month.boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(44);
  // 이번 달이면 ‘오늘’ 자리째 없음, 머리 높이는 그대로
  // 2026-12-01: 높이는 1px로 반올림해 견줌. 그대로 견주면 리눅스 Chromium에서 서브픽셀(44.00001525878906)이
  // 상태에 따라 44로 떨어져 뜬금없이 실패했음(뜻은 ‘오늘’ 알약이 생겨도 머리 높이가 그대로인지)
  const h0 = Math.round((await head.boundingBox())?.height ?? 0);
  await expect(page.getByRole('button', { name: '오늘', exact: true })).toHaveCount(0);
  await goCalMonth(page, 2026, 9);
  await expect(page.getByRole('button', { name: '2026년 9월, 달 고르기' })).toHaveText('9월');
  const today = page.getByRole('button', { name: '오늘', exact: true });
  await expect(today).toBeVisible();
  expect(Math.round((await head.boundingBox())?.height ?? 0)).toBe(h0);
  // ‘오늘’ 작은 알약: 보이는 높이 28, 13/700, 누르는 칸 44, 달 이름과 세로 가운데가 같음
  const tb = await today.boundingBox();
  expect(Math.round(tb?.height ?? 0)).toBe(28);
  const tf = await today.evaluate((e) => {
    const c = getComputedStyle(e);
    const a = getComputedStyle(e, '::after');
    return [c.fontSize, c.fontWeight, parseFloat(a.height)] as const;
  });
  expect(tf[0]).toBe('13px');
  expect(tf[1]).toBe('700');
  expect(tf[2]).toBeGreaterThanOrEqual(44);
  const mb = await page.getByRole('button', { name: '2026년 9월, 달 고르기' }).boundingBox();
  expect(
    Math.abs((tb?.y ?? 0) + (tb?.height ?? 0) / 2 - ((mb?.y ?? 0) + (mb?.height ?? 0) / 2)),
  ).toBeLessThanOrEqual(1);
  await axe(page);
  await today.click();
  await expect(page.getByRole('region', { name: '2026년 10월' })).toBeVisible();
  await expect(page.locator('.hg-cal__date b')).toHaveText('10월 7일 수요일');
  await expect(today).toHaveCount(0);
});

test('캘린더 그림 18장(2026-12-18): 칸 20px·줄 앞 32px, Y-07 그림 고르기 12개 격자(화면 읽기 이름 = 보이는 물건), 연휴 그림', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const arts: [number, string, string][] = [
    [8, 'flower-tulip', '어버이날'],
    [9, 'diamond', '결혼기념일'],
    [10, 'baby', '지후 돌잔치'],
    [12, 'house', '친구 집들이'],
    [13, 'heart', '연애를 시작한 날'],
    [16, 'confetti', '생일 파티'],
    [17, 'users-three', '가족 모임'],
    [20, 'cake', '어머니 생신'],
    [22, 'graduation-cap', '동생 졸업식'],
    [28, 'airplane-tilt', '제주 여행'],
    [29, 'moon-stars', '명절 인사'],
    [30, 'gift', '할머니 칠순'],
  ];
  db.cares.push(
    ...arts.map(([day, art_key, name]) =>
      care({ id: `c-${art_key}`, name, day, art_key, budget: 0 }),
    ),
  );
  // 추석 연휴(설·추석 날짜를 포함해 이어진 공휴일)는 모든 날 같은 그림
  db.holidays.push(
    { date: '2026-09-24', name: '추석 연휴', kind: 'holiday' },
    { date: '2026-09-25', name: '추석', kind: 'holiday' },
    { date: '2026-09-26', name: '추석 연휴', kind: 'holiday' },
  );
  await page.goto('/calendar');
  for (const [day, key] of arts) {
    const img = page
      .getByRole('button', { name: new RegExp(`^10월 ${day}일,`) })
      .locator('.hg-cal__art img');
    await expect(img).toHaveAttribute('src', new RegExp(`${key}[.@-]`));
    expect(await img.getAttribute('alt')).toBe('');
    expect(Math.round((await img.boundingBox())?.width ?? 0)).toBe(20);
  }
  // 금융 일정 월급날(23일, 주말 앞당김)은 고정 그림 wallet
  await expect(
    page.getByRole('button', { name: /^10월 23일,/ }).locator('.hg-cal__art img'),
  ).toHaveAttribute('src', /wallet/);
  // 칸 높이는 그림이 들어와도 모두 같음
  const heights = await page
    .locator('button.hg-cal__day')
    .evaluateAll((els) => [
      ...new Set(els.map((e) => Math.round(e.getBoundingClientRect().height))),
    ]);
  expect(heights).toHaveLength(1);
  // 고른 날 줄 앞 칸: 판 없는 32px 그림
  await page.getByRole('button', { name: /^10월 20일,/ }).click();
  const lead = page.locator('.hg-cal__agenda .hg-list:not(.hg-cal__add) .hg-lead').first();
  await expect(lead).toHaveClass(/hg-lead--art/);
  await expect(lead.locator('img')).toHaveAttribute('src', /cake/);
  expect(Math.round((await lead.boundingBox())?.width ?? 0)).toBe(32);
  await axe(page);
  await shotBoth(page, 'cal-art-y04');

  // 선물 기록(Y-09): 줄 앞 그림 자리는 없음(사진 미리보기만), 그대로
  await page.goto('/calendar/gifts');
  await expect(page.getByRole('heading', { name: '선물 기록' })).toBeVisible();
  await shotBoth(page, 'cal-art-gift');

  // Y-07 그림 고르기: 12개 모두 보이고 화면 읽기 이름은 그림에 보이는 물건
  await page.goto('/calendar');
  await addEntry(page, '+ 일정 추가').click();
  await expect(page.getByRole('heading', { name: '경조사 추가' })).toBeVisible();
  const grid = page.getByRole('list', { name: '그림 고르기' });
  await expect(grid.getByRole('button')).toHaveCount(12);
  const names = await grid
    .getByRole('button')
    .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect(names).toEqual([
    '케이크',
    '하트',
    '반지',
    '보자기 선물',
    '카네이션',
    '파티 고깔',
    '밥상',
    '리스',
    '아기 신발',
    '꽃다발',
    '비행기',
    '청사초롱',
  ]);
  await page.getByRole('button', { name: '생일', exact: true }).click();
  await expect(grid.getByRole('button', { name: '케이크' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await grid.getByRole('button', { name: '청사초롱' }).scrollIntoViewIfNeeded();
  await axe(page);
  if (shots && test.info().project.name === 'narrow') {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: '/tmp/shots/cal-art-picker-light.png', fullPage: true });
  }

  // 9월: 추석 연휴 3일 모두 송편 그림
  await page.goto('/calendar');
  await goCalMonth(page, 2026, 9);
  for (const day of [24, 25, 26])
    await expect(
      page.getByRole('button', { name: new RegExp(`^9월 ${day}일`) }).locator('.hg-cal__art img'),
    ).toHaveAttribute('src', /holiday-chuseok/);
});
