import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding } from './mocks';

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

// 내 정보(S-11) 프로필 사진
function seed(db: MemDb) {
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
    couple_state: 'connected', // 2026-12-07 ADR 0013: 앱은 둘이어야 시작한다
    partner_nickname: '예빈',
    marriage_status: 'married',
    partner_income: 2_700_000,
    partner_income_estimated: true,
    partner_income_unknown: false,
    fixed_total: 1_000_000,
    living_budget: 550_000,
    loan_repayment: 0,
    split_mode: 'half',
    split_ratio: 50,
    split_deferred: false,
    account_mode: 'roles',
    base_day: null,
    base_day_last: false,
  };
}

test('소셜 프로필 사진이 있어도 자동으로 가져오지 않고 기본 고양이를 표시', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.socialPhoto = PNG;
  await page.goto('/settings/me');

  const cat = page.locator('.hg-avatar img').first();
  await expect(cat).toHaveAttribute('src', /avatar-cat-yellow/);
  await expect
    .poll(() => cat.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await axe(page);

  // 2026-12-28 사용자 결정 ‘프로필 사진 직접 등록 제거’: 고르는 버튼도 없다
  await expect(page.getByRole('button', { name: '사진 고르기' })).toHaveCount(0);
  expect(db.socialCalls ?? 0).toBe(0);
  expect(db.me.avatar_path ?? null).toBeNull();
  expect(db.storage ?? []).toEqual([]);
});
