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

test('프로필 사진은 내 정보에서 바로 저장하고 확인 후 지운다', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/settings/me');

  const avatar = page.locator('.hg-avatar-edit img');
  await expect(avatar).toHaveAttribute('src', /avatar-cat-yellow/);
  const firstChooser = page.waitForEvent('filechooser');
  await avatar.click();
  const picker = await firstChooser;
  await picker.setFiles({
    name: 'big.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.alloc(11 * 1024 * 1024),
  });
  await expect(page.getByRole('alert')).toHaveText('10MB 이하 사진만 올릴 수 있어요');

  const input = page.locator('input[type=file]');
  await input.setInputFiles({ name: 'a.gif', mimeType: 'image/gif', buffer: PNG });
  await expect(page.getByRole('alert')).toHaveText(
    '이 파일은 올릴 수 없어요. 사진 파일을 골라 주세요',
  );
  const file = { name: 'me.png', mimeType: 'image/png', buffer: PNG };
  await input.setInputFiles(file);
  await expect(avatar).toHaveAttribute('alt', '찬우');
  await expect(page).toHaveURL(/\/settings\/me$/);
  const path = `space-1/${db.me.id}.jpg`;
  expect(db.me.avatar_path).toBe(path);
  expect(db.storage).toEqual([`/storage/v1/object/avatars/${path}`]);

  const profile = page.getByRole('button', { name: '프로필 사진' });
  await profile.focus();
  await page.keyboard.press('Enter');
  const options = page.getByRole('dialog', { name: '프로필 사진' });
  await expect(options).toBeFocused();
  const replacement = page.waitForEvent('filechooser');
  await options.getByRole('button', { name: '사진 바꾸기' }).click();
  await (await replacement).setFiles([]);
  await expect(options).toHaveCount(0);
  await expect(avatar).toHaveAttribute('alt', '찬우');
  expect(db.storage).toHaveLength(1);

  const prevSrc = await avatar.getAttribute('src');
  expect(prevSrc).toBeTruthy();
  await profile.click();
  const replaceChooser = page.waitForEvent('filechooser');
  await options.getByRole('button', { name: '사진 바꾸기' }).click();
  const replaced = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/storage/v1/object/avatars/${path}`) &&
      response.request().method() === 'POST',
  );
  await (await replaceChooser).setFiles(file);
  expect((await replaced).ok()).toBe(true);
  await expect(avatar).not.toHaveAttribute('src', prevSrc ?? '');

  await profile.click();
  await options.getByRole('button', { name: '사진 지우기' }).click();
  const confirm = page.getByRole('alertdialog', { name: '사진을 지울까요?' });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByText('지우면 되돌릴 수 없어요')).toHaveCount(0);
  await confirm.getByRole('button', { name: '그대로 둘게요' }).click();
  await expect(profile).toBeFocused();
  expect(db.me.avatar_path).toBe(path);

  await profile.click();
  await options.getByRole('button', { name: '사진 지우기' }).click();
  await confirm.getByRole('button', { name: '지울게요' }).click();
  await expect(avatar).toHaveAttribute('src', /avatar-cat-yellow/);
  await expect(page).toHaveURL(/\/settings\/me$/);
  expect(db.me.avatar_path).toBeNull();
});

test('소셜 프로필 사진이 있어도 자동으로 가져오지 않고 기본 고양이를 표시', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.socialPhoto = PNG;
  await page.goto('/settings/me');

  const cat = page.locator('.hg-avatar-edit img');
  await expect(cat).toHaveAttribute('src', /avatar-cat-yellow/);
  await expect
    .poll(() => cat.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await axe(page);

  await expect(page.getByRole('button', { name: '사진 고르기' })).toBeVisible();
  expect(db.socialCalls ?? 0).toBe(0);
  expect(db.me.avatar_path ?? null).toBeNull();
  expect(db.storage ?? []).toEqual([]);
});

test('사진 선택은 내 정보의 뒤로 가기 기록을 추가하지 않는다', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/settings');
  await page
    .getByRole('button', { name: /내 정보/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/settings\/me$/);

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '사진 고르기' }).click();
  await (await chooser).setFiles([]);
  await page.goBack();
  await expect(page).toHaveURL(/\/settings$/);
});
