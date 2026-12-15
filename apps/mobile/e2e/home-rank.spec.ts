import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { fakeBridge, fb } from './fake-bridge';
import { type MemDb, mockOnboarding, seed } from './mocks';

// 홈 자산 순위 티저(H-17, 2026-12-15 사용자 결정 “자산 관리·캘린더 영역 아래에 광고 보고 순위 알려 주는 것,
// 그래프가 블러 처리된 영역이 있어서 클릭을 유도”): 흐릿한 분포 그림 + 안내 한 줄.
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
  db.rank = { pair: true, topPct: 38, views: [], requests: [] };
  prep?.(db);
  await page.goto('/');
  return db;
}
const teaser = (page: Page) => page.locator('.hg-hubrank');

test('자산이 없으면 자산 입력 화면으로(광고 없음)', async ({ page }) => {
  await open(page, (db) => {
    db.assets.length = 0;
  });
  const card = teaser(page);
  await expect(card).toBeVisible();
  await expect(card).toContainText('자산을 입력하면 순위를 알려 드려요');
  await expect(card).toContainText('자산 입력하기');
  // 흐릿한 그림은 장식이라 화면 읽기에서 숨긴다
  await expect(card.locator('.hg-dist--chart')).toHaveAttribute('aria-hidden', 'true');
  await axe(page);
  await card.click();
  await expect(page).toHaveURL(/\/assets\/new$/);
});

test('첫 결과는 광고 없이 바로 F-08(확인창 없음)', async ({ page }) => {
  await open(page);
  const card = teaser(page);
  await expect(card).toContainText('우리 자산은 상위 몇 %일까요?');
  await expect(card).toContainText('확인하기');
  await expect(card.getByText('광고', { exact: true })).toHaveCount(0);
  await card.click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page).toHaveURL(/\/assets\/rank$/);
});

test('지난번 값이면 ‘광고’ 표시 + 확인창 → 광고 → F-08', async ({ page }) => {
  await fakeBridge(page, { signedIn: true, pin: null, ad: 'rewarded' });
  await page.addInitScript(() => localStorage.setItem('sweetwo.pin-asked', '1'));
  await open(page, (db) => {
    db.rank = { pair: true, topPct: 38, views: [{ id: 'v1' }], requests: [] } as never;
    Object.assign(db.me, { rank_month: '2026-09-01', rank_pct: 41, rank_net: 13_000_000 });
  });
  const card = teaser(page);
  await expect(card.getByText('광고', { exact: true })).toBeVisible();
  await expect(card).toContainText('새로 확인하기');
  await axe(page);
  // 한 번 확인받고(2026-12-15 사용자 결정) ‘다음에 볼게요’면 광고도 이동도 없음
  await card.click();
  const ask = page.getByRole('alertdialog', { name: '광고를 보고 순위를 확인할까요?' });
  await expect(ask).toBeVisible();
  await expect(ask).toContainText('광고를 끝까지 보면 이번 달 순위를 알려 드려요');
  await page.getByRole('button', { name: '다음에 볼게요' }).click();
  await expect(ask).toHaveCount(0);
  expect((await fb(page)).ads).toBe(0);
  await expect(page).toHaveURL(/\/$/);
  // 확인하면 광고 뒤 F-08
  await card.click();
  await page.getByRole('button', { name: '광고 보고 확인할게요' }).click();
  await expect(page).toHaveURL(/\/assets\/rank$/);
  expect((await fb(page)).ads).toBe(1);
});
