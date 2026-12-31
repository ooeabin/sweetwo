import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { fakeBridge, fb } from './fake-bridge';
import { type MemDb, mockOnboarding, seed } from './mocks';

// 홈 자산 순위 티저(H-17, 2026-12-15 사용자 결정 “자산 관리·캘린더 영역 아래에 광고 보고 순위 알려 주는 것,
// 그래프가 블러 처리된 영역이 있어서 클릭을 유도” + “그래프는 막대그래프로, 배경은 흰색, 연한 보더” +
// 2026-12-29 사용자 승인 시안 ‘자산 순위 다듬기’: 제목 “우리 자산 비교하기” + 비교 기준 한 줄(가짜 퍼센트 ‘상위 10%’는 없앰)):
// 흰 상자 안에 제목 + “전체 가구 기준” + 흐릿한 막대.
// 자산이 없으면 자산 입력 화면, 있으면 F-08(첫 결과·이번 달 본 순위는 광고 없음, 그 밖은 확인창 → 광고)
const NOW = new Date('2026-10-07T10:00:00+09:00');
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};

function seedAssets(db: MemDb) {
  db.assets.push({
    id: 'a-bank',
    side: 'asset',
    grp: 'cash',
    kind: 'bank',
    name: '입출금 통장',
    amount: 13_000_000,
    principal: null,
    maturity_date: null,
    owner: 'person',
    owner_user_id: db.me.id,
    created_by: db.me.id,
    visibility: 'all',
    status: 'held',
    deleted_at: null,
  } as never);
}

async function open(page: Page, prep?: (db: MemDb) => void) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  seedAssets(db);
  db.rank = { pair: true, topPct: 38, views: [] };
  prep?.(db);
  await page.goto('/');
  return db;
}
const teaser = (page: Page) => page.locator('.hg-hubrank');

test('자산이 없으면 알림창 → 자산 관리로(광고 없음), 제목은 F-01 순위 줄과 같은 한 문구', async ({ page }) => {
  await open(page, (db) => {
    db.assets.length = 0;
    Object.assign(db.space ?? {}, { marriage_status: 'engaged' });
  });
  const card = teaser(page);
  await expect(card).toBeVisible();
  // 결혼 준비 중이면 ‘예비부부’(결혼했어요 = 부부, 연애 중 = 커플)
  await expect(card).toContainText('우리 자산 비교하기');
  // 2026-12-29: 가짜 퍼센트 대신 비교 기준(둘의 합 순위 = 전체 가구). 막대는 장식이라 화면 읽기에서 숨기고, 버튼 이름은 제목
  await expect(card).toHaveAttribute('aria-label', '우리 자산 비교하기');
  await expect(card.locator('.hg-hubrank__sub')).toHaveText('전체 가구 기준');
  await expect(card).not.toContainText('상위 10%');
  await expect(card.locator('.hg-hubrank__bars')).toHaveAttribute('aria-hidden', 'true');
  await axe(page);
  // 2026-12-21 사용자 결정: 입력한 게 없으면 ‘자산 관리로 이동한다’고 알리고 F-01로 보낸다
  await card.click();
  const empty = page.getByRole('alertdialog', { name: '아직 입력한 자산이 없어요' });
  await expect(empty).toBeVisible();
  await expect(empty).toContainText('자산 관리에서 자산과 부채를 먼저 입력해 주세요');
  await empty.getByRole('button', { name: '자산 관리로 가기' }).click();
  await expect(page).toHaveURL(/\/assets$/);
});

test('첫 결과는 광고 없이, 순자산 확인창 하나를 거쳐 F-08', async ({ page }) => {
  await open(page);
  const card = teaser(page);
  // 공통 시드는 ‘결혼했어요’라 ‘부부’
  await expect(card).toContainText('우리 자산 비교하기');
  await expect(card.getByText('광고', { exact: true })).toHaveCount(0);
  // 2026-12-21 사용자 결정: 입력한 게 있으면 비교에 쓸 순자산을 한 번 확인하고 이동(2026-12-29 시안 문구)
  await card.click();
  const ask = page.getByRole('alertdialog', { name: '전체 가구와 비교할까요?' });
  await expect(ask).toBeVisible();
  // 2026-12-30: 금액은 서버가 둘에게 공개된 항목만 합친 값
  await expect(ask).toContainText('둘이 공유한 순자산 13,000,000원을 기준으로 비교해요');
  await ask.getByRole('button', { name: '비교해 볼게요' }).click();
  await expect(page).toHaveURL(/\/assets\/rank$/);
});

test('동의 전이면 첫 비교 확인창이 본인 동의(금액 없음) → 동의하면 F-08 첫 결과(2026-12-30)', async ({
  page,
}) => {
  const db = await open(page, (db) => {
    db.rank = { pair: false, topPct: 38, views: [] };
    db.me.rank_consent = false;
  });
  const card = teaser(page);
  await expect(card.getByText('광고', { exact: true })).toHaveCount(0);
  await card.click();
  const ask = page.getByRole('alertdialog', { name: '전체 가구와 비교할까요?' });
  // 2026-12-31 ‘순위 문구 위계’: 본문 두 문장 + 첫 결과가 무료라 작은 회색 한 줄
  await expect(ask.locator('.hg-modal__body')).toHaveText(
    '공유한 자산에서 부채를 빼고 비교해요. 각자 숨긴 항목은 제외해요.',
  );
  await expect(ask.locator('.hg-modal__note')).toHaveText('첫 비교는 광고 없이 볼 수 있어요.');
  // 동의 전에는 서버가 계산하지 않아 금액이 없다
  await expect(ask).not.toContainText(/\d원/);
  await axe(page);
  // ‘다음에 볼게요’면 동의도 이동도 없음
  await ask.getByRole('button', { name: '다음에 볼게요' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(db.rpc).not.toContain('set_rank_consent');
  await card.click();
  await page.getByRole('alertdialog').getByRole('button', { name: '동의하고 보기' }).click();
  await expect(page).toHaveURL(/\/assets\/rank$/);
  await expect(page.getByText('상위 38%예요')).toBeVisible();
  expect(db.me.rank_consent).toBe(true);
  expect(db.rank?.views).toEqual([{ paid_by_ad: false }]);
});

test('지난번 값이면 ‘광고’ 표시 + 확인창 → 광고 → F-08', async ({ page }) => {
  await fakeBridge(page, { signedIn: true, pin: null, ad: 'rewarded' });
  await page.addInitScript(() => localStorage.setItem('sweetwo.pin-asked', '1'));
  await open(page, (db) => {
    db.rank = { pair: true, topPct: 38, views: [{ id: 'v1' }] } as never;
    Object.assign(db.me, { rank_month: '2026-09-01', rank_pct: 41, rank_net: 13_000_000 });
  });
  const card = teaser(page);
  await expect(card.getByText('광고', { exact: true })).toBeVisible();
  // 광고가 나온다는 것은 누르기 전에 알려야 해서 화면 읽기 이름에도 넣는다(AdMob 정책)
  await expect(card).toHaveAttribute('aria-label', '광고, 우리 자산 비교하기');
  await axe(page);
  // 한 번 확인받고(2026-12-15 사용자 결정) ‘다음에 볼게요’면 광고도 이동도 없음
  await card.click();
  // 2026-12-31 ‘순위 문구 위계’: 이번 달 순위 + 실제 공유 순자산·대상 + 광고 뒤 갱신
  const ask = page.getByRole('alertdialog', { name: '이번 달 순위를 확인할까요?' });
  await expect(ask).toBeVisible();
  await expect(ask.locator('.hg-modal__body')).toHaveText(
    '공유 순자산 13,000,000원을 전체 가구와 비교해요. 광고를 끝까지 보면 순위가 갱신돼요.',
  );
  await page.getByRole('button', { name: '다음에 볼게요' }).click();
  await expect(ask).toHaveCount(0);
  expect((await fb(page)).ads).toBe(0);
  await expect(page).toHaveURL(/\/$/);
  // 확인하면 광고 뒤 F-08
  await card.click();
  await page.getByRole('button', { name: '광고 보고 확인' }).click();
  await expect(page).toHaveURL(/\/assets\/rank$/);
  expect((await fb(page)).ads).toBe(1);
});

test('광고 전 확인창: 금액 가리기면 금액 없이 “공유 순자산을 …”(2026-12-31)', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sweetwo.masked', '1'));
  await open(page, (db) => {
    db.rank = { pair: true, topPct: 38, views: [{ id: 'v1' }] } as never;
    Object.assign(db.me, { rank_month: '2026-09-01', rank_pct: 41, rank_net: 13_000_000 });
  });
  await teaser(page).click();
  const ask = page.getByRole('alertdialog', { name: '이번 달 순위를 확인할까요?' });
  await expect(ask.locator('.hg-modal__body')).toHaveText(
    '공유 순자산을 전체 가구와 비교해요. 광고를 끝까지 보면 순위가 갱신돼요.',
  );
});
