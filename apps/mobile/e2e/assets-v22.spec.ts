import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { fakeBridge, fb } from './fake-bridge';
import { type MemDb, mockOnboarding, YEBIN } from './mocks';

// 자산 관리 v2.2(23 ‘자산 관리 v2.2’, 06 7-8, ADR 0009 결정 11·13): F-01 평가금액(2026-11-30 원금 전환 없앰), F-03q 빠르게 입력하기,
// F-08 두 상태(pair / 또래 중간값), 첫 결과 광고 없음,
// ‘새로 확인하기’ 보상형 광고(흉내 브리지: 끝까지 봄, 닫음, 못 불러옴, 브리지 없음), 첫 비교 확인창 본인 동의(2026-12-30,
// 예전 F-08c 요청·답은 없앰), 공유 항목만 합침. 찬우, 예빈.

const NOW = new Date('2026-10-07T10:00:00+09:00');

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};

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
  visibility: 'all',
  status: 'held',
  created_at: '2026-09-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
  deleted_at: null,
  ...o,
});

/** 찬우(1993년생) + 예빈 합류. withAssets면 공동 통장 300만 + 내 주식(평가 1,000만, 원금 800만) + 신용대출 100만 */
function seed(db: MemDb, o: { joined?: boolean; withAssets?: boolean } = {}) {
  const joined = o.joined ?? true;
  Object.assign(db.me, {
    nickname: '찬우',
    side: 'groom',
    employment: 'regular',
    monthly_income: 3_500_000,
    payday: 25,
    allowance: 500_000,
    birth_year: 1993,
    onboarding_step: 'O-67',
    onboarding_done_at: '2026-08-20T01:00:00Z',
    space_id: 'space-1',
  });
  db.space = {
    id: 'space-1',
    created_by: db.me.id,
    // 2026-12-07 ADR 0013: 앱은 둘이어야 시작하므로 ‘혼자’는 연결을 끊은 뒤(solo)다
    couple_state: joined ? 'connected' : 'solo',
    partner_nickname: '예빈',
    marriage_status: 'married',
    base_day: null,
    base_day_last: false,
  };
  db.partner = joined
    ? { id: YEBIN, nickname: '예빈', side: 'bride', monthly_income: 2_700_000, payday: 10 }
    : null;
  if (o.withAssets === false) return;
  const me = String(db.me.id);
  db.me.asset_share_default = 'sum';
  db.assets.push(
    row({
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
    row({
      id: 'a2',
      side: 'asset',
      grp: 'invest',
      kind: 'stock_kr',
      name: '내 주식',
      amount: 10_000_000,
      principal: 8_000_000,
      owner_user_id: me,
      created_by: me,
    }),
    row({
      id: 'a4',
      side: 'debt',
      grp: 'credit',
      kind: 'credit_loan',
      name: '신용대출',
      amount: 1_000_000,
      owner_user_id: me,
      created_by: me,
    }),
  );
  db.netWorth.push({ month: '2026-09-01', net: 9_000_000, expected: 11_000_000 });
}

const start = async (
  page: Page,
  o: {
    joined?: boolean;
    withAssets?: boolean;
    ad?: 'rewarded' | 'closed' | 'failed' | 'throw';
  } = {},
) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db, o);
  if (o.ad) {
    await fakeBridge(page, { signedIn: true, pin: null, ad: o.ad });
    await page.addInitScript(() => localStorage.setItem('sweetwo.pin-asked', '1'));
  }
  return db;
};

test('F-01: 쪽 합계는 늘 평가금액 기준, 원금 전환 없음(예상 순자산 줄 없음)', async ({ page }) => {
  await start(page);
  await page.goto('/assets?who=all');
  // 2026-12-22 사용자 결정으로 순자산 영역은 없앴다. 평가금액 기준은 쪽 합계로 본다(자산 300 + 1,000 = 1,300만)
  await expect(page.getByRole('region', { name: '순자산', exact: true })).toHaveCount(0);
  await expect(
    page.getByRole('region', { name: '자산', exact: true }).locator('.hg-sechead__count'),
  ).toHaveText('13,000,000원');
  await expect(page.getByText('예상 순자산')).toHaveCount(0);
  await axe(page);
  // 2026-11-30 ‘원금으로 보기’ 전환은 없앰(늘 평가금액)
  await expect(page.getByRole('button', { name: /원금으로 보기/ })).toHaveCount(0);
  await expect(page.getByRole('switch', { name: /원금으로 보기/ })).toHaveCount(0);
});

// 2026-12-22 사용자 결정 ‘공개 범위 기능 없애자’: ‘숨기기·총액만’ 검사와 F-03e(처음 공개 고르기·연결할 때 고르기)
// 검사는 그 기능과 함께 없앴다. F-03q 빠르게 입력하기는 아래 ‘쉬운 첫 입력’에서 함께 본다

test('F-08 동의 전 직접 진입: 첫 비교 확인창(본인 동의)이 뜨고, 닫으면 또래 중간값 + 주 버튼(2026-12-30)', async ({
  page,
}) => {
  const db = await start(page);
  // 내 숨긴 예금 5천만(공유 순자산에 넣지 않음)
  db.assets.push(
    row({
      id: 'a9',
      side: 'asset',
      grp: 'cash',
      kind: 'bank',
      name: '숨긴 예금',
      amount: 50_000_000,
      visibility: 'private',
      owner_user_id: String(db.me.id),
      created_by: String(db.me.id),
    }),
  );
  await page.goto('/assets');
  // 2026-12-21 사용자 결정 “또래 가구와 자산 비교해 보기는 이 페이지에서 제거”: F-01에는 순위 줄이 없다(홈 티저로만)
  await expect(page.getByRole('button', { name: /우리 자산 비교하기/ })).toHaveCount(0);
  // 2026-12-22 ‘순자산 영역 없앰’: F-01에는 순자산 묶음도 없다
  await expect(page.locator('.hg-networth')).toHaveCount(0);
  await page.goto('/assets/rank');
  // 홈 티저와 같은 확인창 하나: 공유 자산·부채만, 숨긴 것은 내 것도 상대 것도 뺌. 동의 전이라 금액은 보이지 않음
  const dialog = page.getByRole('alertdialog', { name: '전체 가구와 비교할까요?' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(
    '둘이 공유한 자산과 부채만 합쳐 비교해요. 숨긴 항목은 내 것도 예빈님 것도 빼요',
  );
  await expect(dialog).not.toContainText(/\d원/);
  await axe(page);
  await dialog.getByRole('button', { name: '다음에 볼게요' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  // 1993년생 → 30대 중간값
  await expect(page.getByText('또래 가구 중간값은 155,850,000원이에요')).toBeVisible();
  await expect(page.getByText(/상위 \d+%/)).toHaveCount(0);
  // 2026-11-27: 머리 아래 24(예전 머리에 붙음)
  const headBottom = await page
    .locator('.hg-pagehead')
    .evaluate((el) => el.getBoundingClientRect().bottom);
  const titleTop = await page
    .locator('.hg-statblock')
    .evaluate((el) => el.getBoundingClientRect().top);
  expect(titleTop - headBottom).toBeGreaterThanOrEqual(23);
  expect(titleTop - headBottom).toBeLessThanOrEqual(25);
  await axe(page);
  expect(db.rpc).not.toContain('set_rank_consent');
  expect(db.rpc).not.toContain('record_rank_view');
  // 아래 고정 주 버튼으로 같은 확인창을 다시 열고 동의 → 상대 동의 없이 바로 첫 결과(광고 없음)
  const cta = page.locator('.hg-stickybar').getByRole('button', { name: '전체 가구와 비교하기' });
  await expect(cta).toBeVisible();
  await cta.click();
  await page.getByRole('alertdialog').getByRole('button', { name: '비교해 볼게요' }).click();
  await expect(page.getByText('상위 50%예요')).toBeVisible();
  expect(db.me.rank_consent).toBe(true);
  expect(db.rank?.views).toEqual([{ paid_by_ad: false }]);
  // 공유 순자산 = 공동 통장 300만 + 내 주식 1,000만 − 신용대출 100만(숨긴 예금 5천만은 뺌)
  await expect(page.locator('.hg-rankvals').getByText('12,000,000원')).toBeVisible();
  await expect(page.getByRole('button', { name: '전체 가구와 비교하기' })).toHaveCount(0);
});

test('F-08 (나): 출생연도가 없으면 ‘출생연도 알려 주기’, 혼자 쓰기면 동의 확인창·버튼 없음', async ({
  page,
}) => {
  const db = await start(page, { joined: false });
  db.me.birth_year = null;
  await page.goto('/assets/rank');
  await expect(page.getByRole('button', { name: /출생연도 알려 주기/ })).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '전체 가구와 비교하기' })).toHaveCount(0);
});

test('F-08 공유한 항목이 없으면 0원 순위 없이 “공유한 자산이 없어요”(2026-12-30)', async ({
  page,
}) => {
  const db = await start(page);
  db.rank = { pair: true, views: [] };
  db.me.rank_consent = true;
  for (const a of db.assets) a.visibility = 'private';
  await page.goto('/assets/rank');
  await expect(page.getByText('공유한 자산이 없어요')).toBeVisible();
  await expect(page.getByText(/상위 \d+%/)).toHaveCount(0);
  await expect(page.getByText(/^0원$/)).toHaveCount(0);
  await expect(
    page.locator('.hg-stickybar').getByRole('button', { name: '자산 관리로 가기' }),
  ).toBeVisible();
  expect(db.rpc).not.toContain('record_rank_view');
  await axe(page);
});

// 2026-12-02 사용자 제보: F-08 → S-11i로 갔다가 ‹를 누르면 두 화면만 무한 왕복했음.
// S-11i의 ‹가 뒤로 가는 대신 F-08을 새로 쌓아(nav(path)) 기록이 늘어나던 것 → useBackOr로 꺼내게 고침
test('F-08 ↔ S-11i 뒤로 무한 왕복 없음(2026-12-02)', async ({ page }, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 머리 ‹');
  const db = await start(page, { joined: false });
  db.me.birth_year = null;
  await page.goto('/assets');
  await page.goto('/assets/rank');
  await page.getByRole('button', { name: /출생연도 알려 주기/ }).click();
  await expect(page).toHaveURL(/birth-year/);
  const back = () => page.getByRole('button', { name: '뒤로' }).first().click();
  await back();
  await expect(page).toHaveURL(/\/assets\/rank$/);
  await back();
  // 예전엔 다시 birth-year로 돌아가 왕복했음. 이제는 그 앞 화면으로 빠져나감
  await expect(page).not.toHaveURL(/birth-year/);
});

test('옛 F-08c 알림 링크 → F-08, 본인 동의 → (가) 첫 결과는 광고 없이, 전체 가구 기준, 홈 배지 기본 끔', async ({
  page,
}) => {
  const db = await start(page, { ad: 'rewarded' });
  db.rank = { pair: false, topPct: 62, views: [] };
  // 2026-12-30: 요청·답하기 화면은 없앴고 옛 주소는 F-08으로. 받는 쪽도 첫 비교 확인창에서 본인만 동의
  await page.goto('/assets/rank/consent/rq-1');
  await expect(page).toHaveURL(/\/assets\/rank$/);
  await expect(page.getByRole('heading', { name: '자산 순위를 같이 볼까요?' })).toHaveCount(0);
  await page.getByRole('alertdialog').getByRole('button', { name: '비교해 볼게요' }).click();
  await expect(page.getByText('상위 62%예요')).toBeVisible();
  await expect(page.getByText('전체 가구 가운데')).toBeVisible();
  // 2026-11-24 그래프 아래 작은 글은 한 줄 + ‘자세히’ 시트로(2026-12-29 시안 시트 문구)
  await expect(page.getByText(/부채를 뺀 순자산을 전체 가구와 비교했어요/)).toHaveCount(0);
  await page.getByRole('button', { name: '자세히' }).click();
  await expect(page.getByText(/부채를 뺀 순자산을 전체 가구와 비교했어요/)).toBeVisible();
  await expect(page.getByText(/같은 연령대만 비교한 결과는 아니에요/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(/30대 가구/)).toHaveCount(0); // 연령대 분포가 아직 없어 연령대라고 하지 않음
  expect(db.rank?.views).toEqual([{ paid_by_ad: false }]);
  expect((await fb(page)).ads).toBe(0);
  // 홈에 순위 표시(2026-12-29 예전 ‘홈에 보여 주기’): 기본 끔 → 켜면 저장
  const sw = page.getByRole('switch', { name: '홈에 순위 표시' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await axe(page);
  await sw.click();
  await expect.poll(() => db.me.rank_badge_home).toBe(true);
});

const pairSeen = (db: MemDb, pct = 41) => {
  db.rank = { pair: true, topPct: 38, views: [{ paid_by_ad: false }] };
  // 지난달에 본 결과(순자산도 그 뒤 바뀜) → 지난번 값 + ‘새로 확인하기’(광고)
  Object.assign(db.me, { rank_month: '2026-09-01', rank_pct: pct, rank_net: 1 });
};

test('새로 확인하기: 광고를 끝까지 보면 기록(paid_by_ad) 후 새 결과', async ({ page }) => {
  const db = await start(page, { ad: 'rewarded' });
  pairSeen(db);
  // 2026-12-21: F-01에는 순위 줄이 없어 홈 티저로 들어간다(광고 표시 + 확인창)
  await page.goto('/');
  const stale = page.locator('.hg-hubrank');
  await expect(stale.locator('.hg-hubrank__ad')).toBeVisible();
  await stale.click();
  await page.getByRole('button', { name: '광고 보고 확인할게요' }).click();
  await expect(page).toHaveURL(/\/assets\/rank$/);
  await expect(page.getByText('상위 38%예요')).toBeVisible();
  expect((await fb(page)).ads).toBe(1);
  expect(db.rank?.views.at(-1)).toEqual({ paid_by_ad: true });
});

test('새로 확인하기: 광고를 닫으면 Toast, 순위를 열지 않음', async ({ page }) => {
  const db = await start(page, { ad: 'closed' });
  pairSeen(db);
  await page.goto('/');
  await page.locator('.hg-hubrank').click();
  await page.getByRole('button', { name: '광고 보고 확인할게요' }).click();
  await expect(page.getByText('광고를 끝까지 보면 새 순위를 보여 드려요')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  expect(db.rank?.views).toHaveLength(1);
});

for (const ad of ['failed', 'throw'] as const)
  test(`새로 확인하기: 광고를 못 불러오면(${ad}) 광고 없이 바로 결과(기록 없음)`, async ({
    page,
  }) => {
    const db = await start(page, { ad });
    pairSeen(db);
    await page.goto('/');
    await page.locator('.hg-hubrank').click();
    await page.getByRole('button', { name: '광고 보고 확인할게요' }).click();
    await expect(page).toHaveURL(/\/assets\/rank$/);
    await expect(page.getByText('상위 38%예요')).toBeVisible();
    expect(db.rank?.views).toHaveLength(1);
  });

test('새로 확인하기: 브리지가 없으면(개발 브라우저) 광고 없이 바로 결과', async ({ page }) => {
  const db = await start(page);
  pairSeen(db);
  await page.goto('/assets/rank');
  // F-08에서도 지난 결과 + ‘새로 확인하기’(광고)
  await expect(page.getByText('상위 41%예요')).toBeVisible();
  // 2026-11-24 지난 결과를 볼 때는 지난달 대비 문장을 숨김
  await expect(page.getByText(/월보다 .*%p/)).toHaveCount(0);
  const refresh = page.getByRole('button', { name: /9월에 본 결과예요/ });
  await expect(refresh).toContainText('광고');
  await axe(page);
  await refresh.click();
  await expect(page.getByText('상위 38%예요')).toBeVisible();
  expect(db.rank?.views).toHaveLength(1);
});

test('홈 H-04 배지: (가)라도 ‘홈에 순위 표시’를 켜야 “상위 n%”', async ({ page }) => {
  const db = await start(page);
  db.rank = { pair: true, topPct: 38, views: [{ paid_by_ad: false }] };
  Object.assign(db.me, { rank_month: '2026-10-01', rank_pct: 38, rank_net: 12_000_000 });
  await page.goto('/');
  await expect(page.locator('.hg-hubtile__badge')).toHaveCount(0);
  db.me.rank_badge_home = true;
  await page.reload();
  await expect(page.locator('.hg-hubtile__badge')).toHaveText('상위 38%');
});

// ---- 첫 자산 입력하기 동기(2026-11-18, 19 H-04, 23 F-02 빈 상태): 궁금함, 파트너 소식, 쉬운 첫 입력 ----

const heading = (page: Page, name: string) =>
  expect(page.getByRole('heading', { name })).toBeVisible();
const tile = (page: Page) => page.getByRole('button', { name: /^자산 관리/ });
const SHOTS = process.env.ASSET_SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

test('H-04 빈 타일(둘): “자산을 입력해 볼까요?” → F-01 빈 폴더 홈 → 폴더·파일 고르고 금액 → 폴더 타일에 합계', async ({
  page,
}) => {
  const db = await start(page, { withAssets: false });
  db.me.asset_share_default = 'sum';
  await page.goto('/');
  await expect(tile(page)).toContainText('자산을 입력해 볼까요?');
  await expect(tile(page)).not.toContainText('+ 자산 추가');
  await expect(tile(page)).not.toContainText('원');
  // 2026-12-14 사용자 결정 ‘자산 관리도 배경 맞춰’: 홈에 오렌지 포인트 상자는 없다(흰 상자 셋 + 옅은 그림자)
  await expect(tile(page)).not.toHaveClass(/hg-hubtile--point/);
  await shot(page, '1-home-empty-tile');
  await axe(page);
  // 2026-12-21 사용자 결정 “항목이 하나도 없을 때도 폴더 화면이 제일 먼저”: 안내 판 대신 폴더 홈
  // (쪽 합계 0원 + 폴더 없음). 추가는 ‘+ 자산 추가’·‘+ 부채 추가’로
  await tile(page).click();
  await expect(page).toHaveURL(/\/assets$/);
  await expect(page.getByText('예빈님이 자산을 입력했어요')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '우리 자산, 한 곳에서 보기' })).toHaveCount(0);
  await expect(page.locator('.hg-guide__step')).toHaveCount(0);
  await expect(page.locator('.hg-folder')).toHaveCount(0);
  await expect(page.getByRole('region', { name: '자산', exact: true })).toBeVisible();
  await shot(page, '2-f01-empty');
  await axe(page);
  // 2026-12-22 ‘폴더만 추가’: 시트에서 폴더(현금성)를 만들고 → 폴더 안 ‘+ 파일 추가’는 종류 시트
  await page
    .getByRole('region', { name: '자산', exact: true })
    .getByRole('button', { name: /^(자산|부채) 추가$/ })
    .click();
  const folderSheet = page.getByRole('dialog', { name: '어떤 폴더를 추가할까요?' });
  await folderSheet.getByRole('button', { name: '현금성', exact: true }).click();
  // 2026-12-22 ‘확인 버튼’: 칩을 고른 뒤 확인을 눌러야 폴더가 생긴다
  // 2026-12-28 사용자 결정 ‘폴더를 만들면 그 폴더 안으로’: 확인을 누르면 바로 폴더가 열린다
  await folderSheet.getByRole('button', { name: '확인' }).click();
  await page.getByRole('button', { name: '파일 추가' }).click();
  await page
    .getByRole('dialog', { name: '어떤 파일을 추가할까요?' })
    .getByRole('button', { name: '입출금 통장', exact: true })
    .click();
  // 2026-12-22 ‘화면 넘기지 말고’: 같은 시트에서 금액까지 받고 그 자리에서 파일이 생긴다
  const amountStep = page.getByRole('dialog', { name: '입출금 통장 금액' });
  await amountStep.getByRole('textbox', { name: '금액' }).fill('23000000');
  await amountStep.getByRole('button', { name: '저장하기' }).click();
  await expect.poll(() => db.assets.at(-1)?.amount).toBe(23_000_000);
  // 추가 화면(F-03)의 묶음·종류 칩 표는 주소로 바로 열어 확인한다(2026-12-22부터 평소 길은 시트)
  await page.goto('/assets/new?side=asset');
  const chips = page.getByRole('group', { name: '묶음', exact: true });
  await expect(chips.getByRole('button')).toHaveText([
    '현금성',
    '예금·적금',
    '청약',
    '투자',
    '연금',
    '저축성 보험',
    '부동산',
    '기타',
  ]);
  await axe(page);
  await chips.getByRole('button', { name: '현금성', exact: true }).click();
  await page
    .getByRole('group', { name: '현금성', exact: true })
    .getByRole('button', { name: '입출금 통장', exact: true })
    .click();
  await heading(page, '자산 추가');
  await expect(page.getByLabel('이름', { exact: true })).toHaveValue('입출금 통장');
  // 폴더 홈(2026-12-22 ‘순자산 영역 없앰’): 자산 머리글 합계 + 묶음 폴더
  await page.goto('/assets');
  await expect(
    page.getByRole('region', { name: '자산', exact: true }).locator('.hg-sechead__count'),
  ).toHaveText('23,000,000원');
  await expect(page.getByRole('button', { name: '현금성 폴더 열기' })).toContainText('23,000,000원');
  await shot(page, '3-f01-after-first');
  await axe(page);
  const saved = db.assets.filter((a) => !a.deleted_at);
  expect(saved.map((a) => [a.name, a.grp, a.kind, a.side, a.amount, a.visibility])).toEqual([
    ['입출금 통장', 'cash', 'bank', 'asset', 23_000_000, 'all'],
  ]);
  expect(saved[0]?.owner_user_id).toBe(db.me.id);
});

test('F-03 추가 화면: 신용대출을 처음부터 파트너에게 숨겨 저장', async ({
  page,
}) => {
  const db = await start(page, { withAssets: false });
  await page.goto('/assets/new?side=debt');
  await page
    .getByRole('group', { name: '묶음', exact: true })
    .getByRole('button', { name: '신용', exact: true })
    .click();
  await page
    .getByRole('group', { name: '신용', exact: true })
    .getByRole('button', { name: '신용대출', exact: true })
    .click();
  await heading(page, '부채 추가');
  const hide = page.getByRole('switch', { name: '파트너에게 숨기기' });
  await expect(hide).not.toBeChecked();
  await hide.click();
  await expect(page.getByRole('radiogroup', { name: '파트너에게 어떻게 보여 줄까요?' })).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: '추가하기', exact: true }).click();
  await expect(page).toHaveURL(/\/assets\/[^/]+\?new=1$/);
  expect(db.assets.map((a) => [a.name, a.side, a.grp, a.amount, a.visibility])).toEqual([
    ['신용대출', 'debt', 'credit', 0, 'private'],
  ]);
});

test('?grp= 는 그 묶음을 고른 채로 추가 화면을 엶', async ({ page }) => {
  await start(page, { withAssets: false });
  await page.goto('/assets/new?side=asset&grp=deposit');
  await heading(page, '자산 추가');
  await expect(page.getByRole('button', { name: '예금·적금', pressed: true })).toBeVisible();
  await expect(page.getByRole('group', { name: '예금·적금', exact: true })).toBeVisible();
  // 2026-12-21 사용자 결정 “어떤 폴더를 추가할지 선택만”: 자산·부채 탭과 ‘빠르게 입력하기’ 줄은 없앴다
  await expect(page.getByRole('tab')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /빠르게 입력하기/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '추가하기', exact: true })).toBeDisabled();
});

test('F-03은 폴더(대분류) 칩 → 파일(소분류) 칩 두 단계(2026-12-21 사용자 결정)', async ({ page }) => {
  await start(page, { withAssets: false });
  await page.goto('/assets/new');
  // 폴더를 고르기 전에는 파일 칩도 이름 칸도 없다
  await expect(page.getByText('어떤 파일인가요?')).toHaveCount(0);
  await expect(page.getByLabel('이름', { exact: true })).toHaveCount(0);
  await page
    .getByRole('group', { name: '묶음', exact: true })
    .getByRole('button', { name: '연금' })
    .click();
  await page
    .getByRole('group', { name: '연금', exact: true })
    .getByRole('button', { name: 'IRP' })
    .click();
  await expect(page.getByLabel('이름', { exact: true })).toHaveValue('IRP');
});


test('H-04 파트너 소식: 내 자산 0개 + 예빈님이 적음(모두 / 총액만) → 이름만 알림(금액 없음), F-01 맨 위 한 줄, 우선순위는 궁금함보다 위', async ({
  page,
}) => {
  const db = await start(page, { withAssets: false });
  db.assets.push(
    row({
      id: 'p1',
      side: 'asset',
      grp: 'cash',
      kind: 'bank',
      name: '예빈 통장',
      amount: 7_700_000,
      owner_user_id: YEBIN,
      created_by: YEBIN,
    }),
  );
  await page.goto('/');
  await expect(tile(page)).toContainText('예빈님이 자산을 입력했어요');
  await expect(tile(page)).not.toContainText('우리 둘 순자산');
  await expect(tile(page)).not.toContainText('770만');
  await shot(page, '4-home-partner-wrote');
  await tile(page).click();
  // 2026-11-30 한 장 목록(F-01) 맨 위 회색 한 줄
  await expect(page).toHaveURL(/\/assets$/);
  await expect(
    page.getByText('예빈님이 자산을 입력했어요. 내 것도 입력하면 우리 둘 순자산이 보여요'),
  ).toBeVisible();
  await axe(page);
  // ‘총액만’: 묶음 개수만 서버가 줌
  db.assets.length = 0;
  db.partnerSums.push({
    side: 'asset',
    grp: 'invest',
    n: 2,
    total: 4_400_000,
    principal_total: 4_000_000,
  });
  await page.goto('/');
  await expect(tile(page)).toContainText('예빈님이 자산을 입력했어요');
  await expect(tile(page)).not.toContainText('440만');
});

test('H-04 파트너가 숨기기만 입력했으면(서버가 아무것도 안 줌) 알리지 않음, 혼자 쓰기·미합류는 “내 순자산, …”', async ({
  page,
}) => {
  const db = await start(page, { withAssets: false });
  await page.goto('/');
  await expect(tile(page)).toContainText('자산을 입력해 볼까요?');
  await expect(tile(page)).not.toContainText('자산을 입력했어요');
  db.space = { ...db.space, couple_state: 'solo' };
  db.partner = null;
  await page.goto('/');
  await expect(tile(page)).toContainText('자산을 입력해 볼까요?');
  await expect(tile(page)).not.toContainText('우리 둘');
});

test('H-04 내 자산이 생기면 지금처럼 순자산 금액', async ({ page }) => {
  await start(page);
  await page.goto('/');
  await expect(tile(page)).toContainText('1,200만 원');  // 2026-12-01 타일 값은 짧은 표기
  await expect(tile(page)).not.toContainText('어디쯤');
});

test('F-08 (가): 순위 위계, 출처 + ‘자세히’, 우리 값 → 다음 구간 → 시트(비교 대상, 중간값, 구간 기준)', async ({
  page,
}) => {
  const db = await start(page);
  db.rank = { pair: true, topPct: 38, views: [{ paid_by_ad: false }] };
  Object.assign(db.me, { rank_month: '2026-10-01', rank_pct: 38, rank_net: 12_000_000 });
  await page.goto('/assets/rank');
  // 2026-12-29 시안: 작은 이름표 + 큰 값, 그래프 아래 통계 이름 옆 ‘자세히’, 굵은 띠 없이 다음 구간 한 줄
  await expect(page.locator('.hg-dist__title b')).toHaveText('상위 38%예요');
  await expect(page.getByText('2025년 가계금융복지조사', { exact: true })).toBeVisible();
  await expect(page.locator('.hg-dist__sub').getByRole('button', { name: '자세히' })).toBeVisible();
  await expect(page.locator('.hg-detail--rank > .hg-band')).toHaveCount(0);
  // 순자산 12,000,000원(상위 91%) → 상위 90%(P10 12,100,000원)까지 100,000원
  const next = page.locator('.hg-ranknext');
  await expect(next).toContainText('상위 90%까지');
  await expect(next).toContainText('100,000원 남았어요');
  await expect(page.getByText(/순자산이 .*이 되면/)).toHaveCount(0);
  await page.getByRole('button', { name: '자세히' }).click();
  const sheet = page.getByRole('dialog', { name: '순위는 이렇게 봐요' });
  await expect(sheet).toContainText('둘이 공유한 자산에서 부채를 뺀 순자산을 전체 가구와 비교했어요');
  await expect(sheet).toContainText('숨긴 항목은 넣지 않고');
  await expect(sheet).toContainText('가운데 가구의 순자산은 238,600,000원이에요');
  await expect(sheet).toContainText('상위 90%의 기준은 12,100,000원이에요');
  await expect(sheet).toContainText('2025년 가계금융복지조사, 2025년 3월 말 기준');
  await axe(page);
  await sheet.getByRole('button', { name: '닫기' }).last().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('F-08 직접 열기: 자산이 하나도 없으면 순위 없이 “아직 입력한 자산이 없어요” + 자산 입력하고 순위 보기', async ({
  page,
}) => {
  const db = await start(page, { withAssets: false });
  db.rank = { pair: true, topPct: 97, views: [] };
  await page.goto('/assets/rank');
  await expect(page.getByText('아직 입력한 자산이 없어요')).toBeVisible();
  await expect(page.getByText(/상위 \d+%/)).toHaveCount(0);
  expect(db.rpc).not.toContain('record_rank_view');
  await axe(page);
  await page
    .locator('.hg-stickybar')
    .getByRole('button', { name: '자산 입력하고 순위 보기' })
    .click();
  await expect(page).toHaveURL(/\/assets\/new/);
});

test('F-08 다시 동의한 뒤(저장 순위 없음): 줄 글자는 F-01과 같은 “확인하기”', async ({ page }) => {
  const db = await start(page);
  db.rank = { pair: true, topPct: 38, views: [{ paid_by_ad: false }] };
  Object.assign(db.me, { rank_month: null, rank_pct: null, rank_net: null });
  await page.goto('/assets/rank');
  const b = page.getByRole('button', { name: /아직 확인하지 않았어요/ });
  await expect(b).toContainText('확인하기');
  await expect(b).not.toContainText('새로 확인하기');
});

test('F-03q 빠른 입력에서 숨긴 항목만 비공개로 저장한다', async ({ page }) => {
  const db = await start(page, { withAssets: false });
  await page.goto('/assets/quick');
  await page.getByRole('textbox', { name: '현금성' }).fill('10000');
  await page.getByRole('textbox', { name: '대출' }).fill('20000');
  await page.getByRole('switch', { name: '대출 파트너에게 숨기기' }).click();
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect.poll(() => db.assets.map((a) => [a.name, a.visibility])).toEqual([
    ['현금성', 'all'],
    ['대출', 'private'],
  ]);
});
