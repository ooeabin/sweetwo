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
  // 2026-12-28 사용자 결정 ‘프로필 사진 직접 등록 제거, 지정된 사진으로 고정’: 고양이 그림만 보인다.
  // 2026-12-30 사용자 승인 ‘S-11 내 정보 개선’: 가운데 큰 원 대신 이름 줄 왼쪽 40
  await expect(page.locator('.hg-avatar--xl')).toHaveCount(0);
  const big = page.getByRole('button', { name: /^이름/ }).locator('.hg-avatar--lg');
  await expect(big).toHaveCSS('width', '40px');
  await expect(big.locator('img')).toHaveAttribute('src', /avatar-cat-yellow/);
  await expect
    .poll(() => big.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  await expect(page.getByRole('button', { name: '프로필 사진' })).toHaveCount(0);
  await axe(page);
});
