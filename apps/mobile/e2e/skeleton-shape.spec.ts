import { test, expect, type Page, type Route } from '@playwright/test';
import { mockOnboarding, seed as seedHome, type MemDb } from './mocks';

// 뼈대 모양 점검(2026-12-08 1차, 2026-12-09 2차, design Skeleton.md): 불러오는 중 뼈대는 **실제 화면과 같은 모양·바탕**이어야
// 내용이 들어올 때 자리와 바탕색이 튀지 않는다.
// 2차는 F-01 자산 관리(순자산 + 막대 + 종류별 합계 묶음)와 W-10 저축·투자 상세(‹ 머리 + 금액 칸 + 접힌 줄).
const NOW = new Date('2026-10-07T10:00:00+09:00');
const SB = 'http://127.0.0.1:54399';

/** 고른 요청만 늦춘다(계정·공간은 그대로 받아 화면까지 들어간다) */
const slowOf = (re: RegExp) => async (route: Route) => {
  if (re.test(route.request().url())) await new Promise((done) => setTimeout(done, 8_000));
  await route.fallback();
};

/** 월급 계획·확인 목록만 늦춘다 */
const slowPlan = slowOf(/pay_checklist|salary_split|checklist/);

/** F-01이 기다리는 것만 늦춘다(자산 행·파트너 합계·순자산 기록) */
const slowAssets = slowOf(/\/rest\/v1\/asset\b|partner_asset_sums|net_worth_history/);

/** W-10이 기다리는 것만 늦춘다(저금 항목) */
const slowGoals = slowOf(/\/rest\/v1\/goal\b|space_goals/);

/** F-01에 자산·부채와 달마다 순자산 기록을 심는다(막대는 2달 이상일 때만 나옴) */
function seedAssets(db: MemDb) {
  const me = String(db.me.id);
  const row = (o: Record<string, unknown>) => ({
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
    owner_user_id: me,
    created_by: me,
    visibility: 'all',
    status: 'held',
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-10-01T00:00:00Z',
    deleted_at: null,
    ...o,
  });
  db.assets.push(
    row({
      id: 'c1',
      side: 'asset',
      grp: 'cash',
      kind: 'bank',
      name: '생활비 통장',
      amount: 2_000_000,
    }),
    row({
      id: 'd1',
      side: 'asset',
      grp: 'deposit',
      kind: 'saving',
      name: '여행 적금',
      amount: 9_600_000,
    }),
    row({
      id: 'l1',
      side: 'debt',
      grp: 'credit',
      kind: 'credit_loan',
      name: '신용대출',
      amount: 1_000_000,
    }),
  );
  db.netWorth.push(
    { month: '2026-08-01', net: 9_000_000, expected: 9_500_000 },
    { month: '2026-09-01', net: 10_000_000, expected: 10_500_000 },
  );
}

async function open(page: Page, path: string, slow = slowPlan) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seedHome(db);
  seedAssets(db);
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
  await page.route(`${SB}/**`, slow);
  await page.goto(path);
}

test('W-02 뼈대: 흰 바탕 위 종류별 포스트잇과 확인 줄', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await open(page, '/salary');
  const paper = page.locator('.hg-skelpaper');
  await expect(paper).toHaveCount(2);
  await expect(paper.first()).toBeVisible();
  await expect(paper.locator('.hg-skelpaper__row')).toHaveCount(5);
  await expect(page.locator('.hg-frame')).toHaveClass(/hg-frame--alt/);
  await expect(page.locator('.hg-frame')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  // 2026-12-18 포스트잇: 종이색은 잘린 모서리를 따라가는 배경 레이어(::before)가 칠한다
  await expect(
    paper.first().evaluate((el) => getComputedStyle(el, '::before').backgroundColor),
  ).resolves.toBe('rgb(255, 246, 221)');
  await expect(page.locator('.hg-mhead__title')).toHaveText('이번 달 수입 체크');
});

test('W-01t 뼈대도 회색 바탕, 그 밖 화면(알림)은 흰 바탕 그대로', async ({ page }, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await open(page, '/salary/plan');
  await expect(page.locator('.hg-mhead__title')).toHaveText('월 수입 계획 템플릿');
  await expect(page.locator('.hg-skel').first()).toBeVisible();
  await expect(page.locator('.hg-frame')).toHaveClass(/hg-frame--alt/);

  await page.goto('/notifications');
  await expect(page.getByRole('heading', { level: 1, name: '알림' })).toBeVisible();
  await expect(page.locator('.hg-frame')).not.toHaveClass(/hg-frame--alt/);
});

test('F-01 뼈대: 누구 것 칩 + 자산·부채 머리글 + 폴더 타일(흰 바탕, 실제 화면과 같은 클래스)', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await open(page, '/assets', slowAssets);
  // 2026-12-22 ‘순자산 영역 없앰’ + ‘뼈대는 지금 화면 모양 그대로’: 칩 셋 → 쪽 머리글 둘 + 폴더 타일 + ‘+ 추가’
  await expect(page.locator('.hg-whochips .hg-chip')).toHaveCount(3);
  await expect(page.locator('.hg-networth')).toHaveCount(0);
  await expect(page.locator('.hg-mbars')).toHaveCount(0);
  await expect(page.locator('.hg-sides .hg-side')).toHaveCount(2);
  await expect(page.locator('.hg-sechead')).toHaveCount(2);
  await expect(page.locator('.hg-folders .hg-folder')).toHaveCount(4);
  await expect(page.locator('.hg-folders .hg-folderadd')).toHaveCount(2);
  // 바탕은 실제 F-01과 같은 흰 바탕
  await expect(page.locator('.hg-frame')).not.toHaveClass(/hg-frame--alt/);
  await expect(page.locator('.hg-mhead__title')).toHaveText('자산 관리');
});

test('W-10 뼈대: ‹ 머리 + 금액 칸 + 빠른 칩 + 접힌 줄 넷', async ({ page }, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await open(page, '/salary/items/goal-h', slowGoals);
  // 머리는 본문 맨 위(실제 화면과 같은 hg-pagehead): ‹ 자리 + 제목 자리 + ⋯ 자리
  const head = page.locator('.hg-pagehead');
  await expect(head).toBeVisible();
  await expect(head.locator('.hg-skel')).toHaveCount(3);
  // 금액 칸(hg-amount)과 빠른 칩 셋
  await expect(page.locator('.hg-amountin .hg-amount .hg-skel')).toBeVisible();
  await expect(page.locator('.hg-amountin > .hg-quick > .hg-skel')).toHaveCount(3);
  // 접힌 줄 넷(실제 줄과 같은 56px 칸)
  await expect(page.locator('.hg-form__fold')).toHaveCount(4);
  // 바탕은 실제 화면과 같은 흰 바탕, 목록 카드 뼈대(hg-skelcard)는 쓰지 않는다
  await expect(page.locator('.hg-skelcard')).toHaveCount(0);
  await expect(page.locator('.hg-frame')).not.toHaveClass(/hg-frame--alt/);
});

test('화면 문(계정을 처음 받는 중)도 주소대로 같은 모양: /assets·/salary/items/:id', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  // 계정·공간을 늦추면 화면 문(RouteLoadingFrame)이 주소로 모양을 고른다
  await open(page, '/assets', slowOf(/app_user|couple_space/));
  // 2026-12-22: F-01 뼈대는 폴더 홈 모양(순자산 막대 없음)
  await expect(page.locator('.hg-folders .hg-folder').first()).toBeVisible();

  await page.goto('/salary/items/goal-h');
  await expect(page.locator('.hg-form__fold')).toHaveCount(4);
});
