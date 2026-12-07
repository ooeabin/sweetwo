import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding } from './mocks';

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const heading = (page: Page, name: string | RegExp) =>
  expect(page.getByRole('heading', { name }).first()).toBeVisible();
const NOW = new Date('2026-10-07T10:00:00+09:00');

// 가이드(S-01~S-03), 체크리스트 할 일, 내 답 다시 보기(S-17). 찬우, 예빈 합류 전, 신혼 첫해.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

// 프로필 사진(docs/spec/25-settings.md S-11e). 찬우, 예빈 합류 전.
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

test('프로필 사진(S-11e): 너무 큰 사진은 막음 → 고르기 → 자르기 → 저장 → 사진, 지우기', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/settings/me');
  await expect(page.locator('.hg-avatar--xl img')).toHaveAttribute('src', /avatar-cat-yellow/);
  await page.getByRole('button', { name: '사진 바꾸기' }).click();
  await heading(page, '프로필 사진');
  // 2026-12-03 사용자 결정으로 고지 줄은 없앰
  await expect(page.getByText('나만 볼 수 있어요')).toHaveCount(0);
  await axe(page);

  const input = page.getByLabel('사진 고르기', { exact: true });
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

  await input.setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PNG });
  const stage = page.getByRole('group', { name: '사진 위치, 화살표로 옮겨요' });
  await expect(stage).toBeVisible();
  await stage.focus();
  await page.keyboard.press('+');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('slider', { name: '확대' })).toHaveAttribute('aria-valuenow', '110');
  await expect(page.getByRole('img', { name: '미리보기' })).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: '저장할게요' }).click();
  await expect(page.getByText('사진을 바꿨어요')).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/me$/);
  expect(db.me.avatar_path).toBe(`space-1/${db.me.id}.jpg`);
  expect(db.storage).toEqual([`/storage/v1/object/avatars/space-1/${db.me.id}.jpg`]);
  await expect(page.getByRole('img', { name: '찬우' })).toBeVisible();

  // 2026-12-03 사용자 결정: ‘사진 바꾸기·지우기’ 글자 버튼을 없애고 사진 위 카메라 하나로. 지우기는 사진 화면 안에서
  await page.getByRole('button', { name: '사진 바꾸기' }).click();
  await heading(page, '프로필 사진');
  // 2026-12-04 ‘확인창 기준’: 지우기는 늘 확인창
  await page.getByRole('button', { name: '사진 지우기' }).click();
  await page
    .getByRole('alertdialog', { name: '사진을 지울까요?' })
    .getByRole('button', { name: '지울게요' })
    .click();
  await expect(page.getByText('사진을 지웠어요')).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/me$/);
  expect(db.me.avatar_path).toBeNull();
  await expect(page.locator('.hg-avatar--xl img')).toHaveAttribute('src', /avatar-cat-yellow/);
  // 사진이 없으면 그 화면에 ‘사진 지우기’도 없음
  await page.getByRole('button', { name: '사진 바꾸기' }).click();
  await expect(page.getByRole('button', { name: '사진 지우기' })).toHaveCount(0);
});

test('소셜 계정에서 직접 지정한 사진(S-11e 처음 사진, 2026-11-18): 처음 한 번 가져와 저장, 지우면 다시 안 가져옴', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.socialPhoto = PNG;
  await page.goto('/settings/me');
  await expect(page.getByRole('img', { name: '찬우' })).toBeVisible();
  expect(db.me.avatar_path).toBe(`space-1/${db.me.id}.jpg`);
  expect(db.storage).toEqual([`/storage/v1/object/avatars/space-1/${db.me.id}.jpg`]);
  expect(db.me.avatar_social_checked_at).toBeTruthy();
  expect(db.socialCalls).toBe(1);
  expect(db.socialBody).toEqual({ provider: 'kakao', token: 'e2e-provider-token' });
  // 지정 아바타 고르기 격자 없음, 올리기만
  await page.getByRole('button', { name: '사진 바꾸기' }).click();
  await heading(page, '프로필 사진');
  await expect(page.locator('.hg-artpick')).toHaveCount(0);
  await expect(page.getByLabel('사진 고르기', { exact: true })).toBeAttached();
  await axe(page);

  await page.getByRole('button', { name: '사진 지우기' }).click();
  await page
    .getByRole('alertdialog', { name: '사진을 지울까요?' })
    .getByRole('button', { name: '지울게요' })
    .click();
  await expect(page.getByText('사진을 지웠어요')).toBeVisible();
  await page.reload();
  await expect(page.locator('.hg-avatar--xl img')).toHaveAttribute('src', /avatar-cat-yellow/);
  expect(db.me.avatar_path).toBeNull();
  expect(db.socialCalls).toBe(1);
});

test('소셜 기본 이미지면(함수가 204) 소셜 사진 주소가 있어도 기본 고양이(S-11 설정 홈, 우리 둘, 다크, 좁은 창, axe)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/settings/me');
  await expect.poll(() => db.me.avatar_social_checked_at).toBeTruthy();
  await expect(page.locator('.hg-avatar--xl img')).toHaveAttribute('src', /avatar-cat-yellow/);
  expect(db.me.avatar_path ?? null).toBeNull();
  // 소셜 계정 사진 주소(user_metadata)는 어느 화면에서도 이미지로 쓰지 않음
  await page.goto('/settings');
  await expect(page.locator('.hg-avatar')).not.toHaveCount(0);
  await expect(page.locator('img[src*="kakaocdn"], img[src*="googleusercontent"]')).toHaveCount(0);
  const profileRow = page.getByRole('button', { name: /내 정보/ });
  await expect(profileRow.locator('.hg-avatar img')).toHaveAttribute('src', /avatar-cat-yellow/);
  await axe(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await axe(page);
  await page.setViewportSize({ width: 360, height: 700 });
  await expect(page.locator('.hg-avatar:visible').first()).toBeVisible();
  await axe(page);
  await page.reload();
  await page.goto('/settings/me');
  await expect(page.locator('.hg-avatar--xl img')).toHaveAttribute('src', /avatar-cat-yellow/);
  expect(db.socialCalls).toBe(1);
});

test('토큰이 없으면(다시 실행) 소셜 사진을 부르지 않고 기본 고양이(시도도 남기지 않음)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.addInitScript(() => {
    const s = JSON.parse(localStorage.getItem('sb-session') ?? '{}') as Record<string, unknown>;
    delete s.provider_token;
    localStorage.setItem('sb-session', JSON.stringify(s));
  });
  db.socialPhoto = PNG;
  await page.goto('/settings/me');
  await expect(page.locator('.hg-avatar--xl img')).toHaveAttribute('src', /avatar-cat-yellow/);
  expect(db.socialCalls ?? 0).toBe(0);
  expect(db.me.avatar_path ?? null).toBeNull();
});

// 2026-12-03 사용자 제보: ‘내 정보 → 프로필 사진’에서 ‹를 누르면 두 화면이 무한 왕복했다.
// ‹가 경로를 새로 쌓지 않고 온 곳으로 돌아가는지(useBackOr) 본다. DEV_GUIDE ‘머리 ‹(뒤로)’
test('‹는 온 곳으로: 프로필 사진에서 ‹ → 내 정보, 기기 뒤로는 사진 화면으로 돌아오지 않음', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/settings');
  // 넓은 창에서는 줄 앞 사람 원 글자가 이름 앞에 붙어 ‘찬우내 정보…’가 되므로 ^로 묶지 않는다
  await page.getByRole('button', { name: /내 정보/ }).first().click();
  await expect(page).toHaveURL(/\/settings\/me$/);
  await page.getByRole('button', { name: '사진 바꾸기' }).click();
  await heading(page, '프로필 사진');
  // 좁은 창은 머리 ‹(‘뒤로’), 넓은 창은 아래 ‘이전’ 버튼
  await page.getByRole('button', { name: /^(뒤로|이전)$/ }).locator('visible=true').first().click();
  await expect(page).toHaveURL(/\/settings\/me$/);
  // 기기 뒤로는 그 위 화면(설정)으로. 예전처럼 쌓았으면 여기서 사진 화면으로 되돌아왔다
  await page.goBack();
  await expect(page).toHaveURL(/\/settings$/);
});
