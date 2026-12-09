import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding } from './mocks';

// Avatar: 사진이 안 열리면 기본 고양이. S-12 두 원은 4px 겹치고 시작한 사람이 먼저.

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');

function seed(db: MemDb, names: { me: string; partner: string }) {
  Object.assign(db.me, {
    nickname: names.me,
    side: 'groom',
    employment: 'regular',
    monthly_income: 3_500_000,
    payday: 25,
    payday_last: false,
    allowance: 500_000,
    onboarding_step: 'O-67',
    onboarding_done_at: '2026-09-20T01:00:00Z',
    space_id: 'space-1',
    avatar_path: 'space-1/chanwoo.jpg',
    avatar_updated_at: '2026-10-01T00:00:00Z',
  });
  db.space = {
    id: 'space-1',
    created_by: db.me.id,
    couple_state: 'connected',
    joint_cycle_day: null,
    partner_nickname: names.partner,
    marriage_status: 'married',
    partner_income: 2_500_000,
    fixed_total: 1_000_000,
    living_budget: 550_000,
    loan_repayment: 300_000,
    split_mode: 'half',
    account_mode: 'roles',
    base_day: 25,
    base_day_last: false,
  };
  db.partner = {
    id: 'yebin',
    nickname: names.partner,
    side: 'bride',
    employment: 'regular',
    monthly_income: 2_500_000,
    payday: 10,
    payday_last: false,
    allowance: 500_000,
  };
}

// 사진 파일이 안 열리는 경우(주소 만료, 저장소 오류)
const breakPhotos = (page: Page) =>
  page.route(/\/storage\/v1\/object\/sign\/avatars\/.+/, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ status: 404, body: 'not found' })
      : route.fallback(),
  );

test('사진 주소가 안 열리면 깨진 그림 대신 기본 고양이: 설정 홈(S-10), 내 정보(S-11)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db, { me: '은호', partner: '예빈' });
  await breakPhotos(page);

  await page.goto('/settings');
  const row = page.getByRole('button', { name: /^내 정보/ });
  const profile = row.locator('.hg-avatar');
  await expect(profile).toHaveCSS('width', '40px');
  await expect(profile).toHaveCSS('height', '40px');
  await expect(profile.locator('img')).toHaveAttribute('src', /avatar-cat-yellow/);

  await page.goto('/settings/me');
  const big = page.locator('.hg-avatar-edit .hg-avatar');
  await expect(big).toHaveClass(/hg-avatar--xl/);
  await expect(big.locator('img')).toHaveAttribute('src', /avatar-cat-yellow/);
  await expect
    .poll(() => big.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  await page.getByRole('button', { name: '프로필 사진' }).click();
  const options = page.getByRole('dialog', { name: '프로필 사진' });
  await expect(options.getByRole('button', { name: '사진 지우기' })).toBeVisible();
  await axe(page);
});

test('직접 올린 프로필 사진은 기본 고양이보다 먼저 표시', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db, { me: '은호', partner: '예빈' });
  await page.goto('/settings/me');
  const big = page.locator('.hg-avatar-edit .hg-avatar');
  await expect(big.locator('img')).toHaveCount(1);
  await expect(big).toHaveClass(/hg-avatar--photo/);
  await expect(big.locator('img')).toHaveAttribute('alt', '은호');
  await page.goto('/settings/couple');
  const avatars = page.locator('.hg-avatars--lap img');
  await expect(avatars.nth(0)).toHaveAttribute('src', /chanwoo\.jpg/);
  await expect(avatars.nth(1)).toHaveAttribute('src', /avatar-cat-black/);
});

for (const [label, patch, invite] of [
  ['연결됨', {}, false],
  ['연결 해제 대기', { couple_state: 'unlink_pending' }, false],
  // 2026-12-07 ADR 0013: ‘초대 중’(미합류) 줄은 뺌 — 앱은 둘이어야 시작하므로 그 상태가 없고,
  // 연결을 끊고 혼자 쓰는 사람(solo)에게는 파트너 원 자체가 없어 두 원 겹침을 볼 자리가 아니다
] as const) {
  for (const isStarter of [true, false]) {
    test(`우리 둘(S-12) ${label}, ${isStarter ? '시작한 사람' : '합류한 사람'}: 노랑·검정 순으로 4px 겹침`, async ({
      page,
    }) => {
      await page.clock.setFixedTime(NOW);
      const db = await mockOnboarding(page, { now: NOW });
      seed(db, { me: '찬우', partner: '예빈' });
      db.me.avatar_path = null;
      Object.assign(db.space ?? {}, patch, { created_by: isStarter ? db.me.id : db.partner?.id });
      if (invite)
        db.invites.push({
          code: 'K7M2QX',
          expires_at: '2026-10-22T00:00:00Z',
          used_at: null,
          reserved_by: null,
          reserved_until: null,
        });
      if (label === '연결 해제 대기')
        db.unlinks.push({
          id: 'u1',
          space_id: 'space-1',
          requested_by: db.me.id,
          requested_at: '2026-10-05T01:00:00Z',
          deadline: '2026-10-19',
          ratio: 50,
          plan: [],
          status: 'pending',
          cancelled_at: null,
          confirmed_at: null,
        });
      await page.goto('/settings/couple');
      const stack = page.locator('.hg-avatars--lap');
      const avatars = stack.locator('img');
      await expect(avatars.nth(0)).toHaveAttribute('src', /avatar-cat-yellow/);
      await expect(avatars.nth(1)).toHaveAttribute('src', /avatar-cat-black/);

      const [first, second] = await Promise.all([
        avatars.nth(0).boundingBox(),
        avatars.nth(1).boundingBox(),
      ]);
      expect(first?.width).toBe(40);
      expect(second?.width).toBe(40);
      expect(first && second && first.x + first.width - second.x).toBeCloseTo(4, 0);
      await expect(stack.locator('.hg-avatar').nth(1)).toHaveCSS('box-shadow', /0px 0px 0px 2px/);
      await axe(page);
    });
  }
}
