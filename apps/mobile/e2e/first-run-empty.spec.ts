import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { chanwoo, emptyV22, type MemDb, mockOnboarding, seed } from './mocks';

// W-02 빈 상태, 빈 화면 다음 행동(Y-09, W-21, N-01), 홈 캘린더 타일,
// 합쳐서 엔진 오류 a(W-02 첫날 다 확인 안 뜸)·b(H-12 쓸 곳 메모 이동, 2026-11-26 H-12를 홈에서 없애 테스트도 지움)·c(미계획 금액 일치). 찬우 350만 원 25일, 10월 7일.
const NOW = new Date('2026-10-07T10:00:00+09:00');
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const PARTNER = {
  id: 'yebin',
  nickname: '예빈',
  side: 'bride',
  employment: 'regular',
  monthly_income: 2_700_000,
  payday: 10,
  payday_last: false,
  allowance: 270_000,
};

const NOTI_ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const noti = (p: Record<string, unknown>) => ({
  user_id: 'me',
  space_id: 'space-1',
  kind: 'care_day',
  target: '/calendar',
  body: null,
  push_title: null,
  push_hidden: false,
  icon: null,
  actor_id: null,
  read_at: null,
  created_at: '2026-10-07T00:48:00Z',
  ...p,
});

async function open(page: Page, prep?: (db: MemDb) => void, url = '/') {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.v22 = emptyV22();
  prep?.(db);
  await page.goto(url);
  return db;
}
const clearPlan = (db: MemDb) => {
  const list = db.checklists[0];
  if (list) list.pay_check_line = [];
};
/** 합쳐서 + 찬우가 관리(D): 공동 월급 계획·확인 목록 */
const joint = (db: MemDb) => {
  Object.assign(db.space ?? {}, {
    couple_state: 'connected',
    partner_nickname: '예빈',
    joint_cycle_day: 25,
  });
  db.partner = PARTNER;
  for (const sp of db.splits) sp.owner_user_id = null;
  for (const ch of db.checklists) ch.owner_user_id = null;
  for (const g of db.goals) g.owner_user_id = null;
};

test('W-02 빈 확인 목록은 짧은 상태만 보여 준다', async ({ page }) => {
  await open(page, clearPlan, '/salary');
  await expect(page.getByText('체크할 항목이 없어요', { exact: true })).toBeVisible();
  await expect(page.locator('.hg-guide')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '월 수입 계획 세우기' })).toHaveCount(0);
  await expect(page.getByRole('group', { name: '이번 달 수입' })).toHaveCount(0);
  await axe(page);
});

test('선물 기록 빈 상태: 제목 한 줄 + 제자리 회색 “+ 기념일 입력하기”(보통 크기) → 경조사 추가(Y-07)', async ({
  page,
}) => {
  await open(page, undefined, '/calendar/gifts');
  await expect(page.getByText('아직 선물 기록이 없어요')).toBeVisible();
  // 설명 문구 없음(제목 한 줄 + 버튼 하나)
  await expect(page.getByText('다가오는 생일·기념일을 먼저')).toHaveCount(0);
  const add = page.getByRole('button', { name: '+ 기념일 입력하기' });
  // 화면 일부 빈 상태(밑줄 탭 아래): 아래 고정 바가 아니라 제자리, 보통 크기(2026-11-26 ‘빈 상태 A안’)
  await expect(page.locator('.hg-stickybar')).toHaveCount(0);
  await expect(add).not.toHaveClass(/hg-btn--sm/);
  const box = await add.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(43.9);
  // 회색 보조 버튼(오렌지 채움 아님), 글자 700
  await expect(add).toHaveCSS('font-weight', '700');
  const bg = await add.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).not.toBe('rgb(255, 119, 22)');
  await axe(page);
  await add.click();
  await expect(page).toHaveURL(/\/calendar\/add\//);
  await expect(page.getByRole('heading', { name: '경조사 추가' })).toBeVisible();
});

test('지난 달 모아보기 빈 상태: 월 수입 계획이 있으면 제목만(아래 고정 바 없음)', async ({ page }) => {
  // 계획 있음(확인 목록에 들어갈 줄이 있음): 문구만
  await open(page, undefined, '/salary/archive');
  await expect(page.getByText('아직 지난 달 기록이 없어요')).toBeVisible();
  await expect(page.getByText('첫 월 수입날이 지나면 여기에 모여요')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '월 수입 계획 세우기' })).toHaveCount(0);
  await expect(page.locator('.hg-stickybar')).toHaveCount(0);
  await axe(page);
});

test('지난 달 모아보기 빈 상태: 월 수입 계획이 없으면 아래 고정 주 버튼 “월 수입 계획 세우기” → W-01', async ({
  page,
}) => {
  await open(
    page,
    (db) => {
      for (const s of db.splits) s.split_line = [];
      clearPlan(db);
    },
    '/salary/archive',
  );
  await expect(page.getByText('아직 지난 달 기록이 없어요')).toBeVisible();
  await expect(page.getByText('첫 월 수입날이 지나면 여기에 모여요')).toHaveCount(0);
  // 화면 전체가 빈 상태: 아래 고정 주 버튼(2026-11-26 ‘빈 상태 A안’)
  const add = page
    .locator('.hg-stickybar')
    .getByRole('button', { name: '월 수입 계획 세우기', exact: true });
  await expect(add).toBeVisible();
  await expect(add).toHaveClass(/hg-btn--primary/);
  // 내용이 짧아도 화면 아래(남는 높이를 빈 상태가 채움)
  const vh = page.viewportSize()?.height ?? 0;
  const ab = await add.boundingBox();
  expect((ab?.y ?? 0) + (ab?.height ?? 0)).toBeGreaterThan(vh - 120);
  await axe(page);
  await add.click();
  await expect(page).toHaveURL(/\/salary\/plan/);
});

test('알림이 거의 없을 때: 목록 아래 “알림 종류 고르기” → 알림 설정, 많으면 안 보임', async ({
  page,
}) => {
  const db = await open(
    page,
    (d) => {
      d.notifications.push(noti({ id: NOTI_ID(1), title: '마케팅 정보 받기에 동의했어요' }));
    },
    '/notifications',
  );
  await expect(page.getByText('마케팅 정보 받기에 동의했어요')).toBeVisible();
  const pick = page.getByRole('button', { name: '알림 종류 고르기' });
  await expect(pick).toBeVisible();
  // 2026-11-27 ‘버튼·색 정리’: 작은 버튼 보이는 높이 32 하나, 누르는 칸 44는 ::after
  expect(Math.round((await pick.boundingBox())?.height ?? 0)).toBe(32);
  expect(await pick.evaluate((b) => getComputedStyle(b, '::after').height)).toBe('44px');
  await axe(page);
  await pick.click();
  await expect(page).toHaveURL(/\/settings\/notifications/);
  // 4개 이상이면 안 그림
  for (let i = 2; i <= 4; i++)
    db.notifications.push({
      ...db.notifications[0],
      id: NOTI_ID(i),
      title: `알림 ${i}`,
    });
  await page.goto('/notifications');
  await expect(page.getByText('알림 4')).toBeVisible();
  await expect(page.getByRole('button', { name: '알림 종류 고르기' })).toHaveCount(0);
});

// 2026-12-02 자동 줄을 없애며 지움: ‘합쳐서 엔진 첫날: 손 줄이 없고 자동 줄만이면…’ 테스트는 전제(자동 줄)가 사라짐

test('손 줄을 확인해서 끝나면 다 확인 상태는 그대로(축하는 사용자가 확인했을 때만)', async ({
  page,
}) => {
  await open(
    page,
    (db) => {
      for (const l of (db.checklists[0]?.pay_check_line ?? []) as Record<string, unknown>[])
        Object.assign(l, {
          state: 'checked',
          checked_by: chanwoo.id,
          checked_at: '2026-09-26T01:00:00Z',
        });
    },
    '/salary',
  );
  // 2026-12-18 사용자 결정 “전체 완료됐다는 한 문장 정도만”: 큰 금액 아래 한 줄
  await expect(page.getByText(/계획 체크 완료!$/)).toBeVisible();
  await expect(page.getByText('이번 달은 자동으로 나가는 것뿐이에요')).toHaveCount(0);
});

test('저축·투자 추가 2단계: 변동 ‘미계획 금액’ 보조 없이 고정 질문만(2026-12-16 사용자 결정)', async ({
  page,
}) => {
  const db = await open(
    page,
    (d) => {
      joint(d);
      d.goals.splice(0);
      const row = (
        id: string,
        kind: string,
        user: string | null,
        amount: number,
        sort: number,
      ) => ({
        id,
        split_id: 'split-1',
        kind,
        goal_id: null,
        user_id: user,
        name: null,
        amount,
        sort,
        in_checklist: true,
        auto_pay: false,
        auto_day: null,
      });
      for (const sp of d.splits)
        sp.split_line = [
          row('l-a1', 'allowance', chanwoo.id, 350_000, 0),
          row('l-a2', 'allowance', 'yebin', 300_000, 1),
        ];
      for (const c of d.checklists) c.pay_check_line = [];
      Object.assign(d.me, { monthly_income: 3_500_000 });
      Object.assign(d.partner as object, { monthly_income: 2_700_000 });
    },
    '/salary/plan/current',
  );
  // 수입 350 + 270 = 620만, 용돈 35 + 30 = 65만 → 555만 원.
  // 2026-12-18 사용자 결정: 미계획 줄은 합계 대신 사람별 남은 금액으로 나눠 보인다(합이 555만)
  await expect(page.locator('.hg-plansum__lpeople')).toContainText('3,150,000원');
  await expect(page.locator('.hg-plansum__lpeople')).toContainText('2,400,000원');
  await page.goto('/salary/items/new');
  await page.getByRole('button', { name: '적금', exact: true }).click();
  // 2026-12-16 사용자 결정 ‘금액 달라지게 보이게 하지 말고 그냥 고정문구로’: 저축·투자 추가 2단계는 변동 ‘미계획 금액’
  // 보조를 더 이상 보여 주지 않고 고정 질문만 둔다(예전엔 W-01 plansum과 같은 값을 머리에 표시했음)
  await expect(page.getByRole('heading', { name: /매달 얼마씩 모을까요/ })).toBeVisible();
  await expect(page.getByText(/미계획 금액 [\d,]+원/)).toHaveCount(0);
  expect(db.splits.length).toBeGreaterThan(0);
  await axe(page);
});
