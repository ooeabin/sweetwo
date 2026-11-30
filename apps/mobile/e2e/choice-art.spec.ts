import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding, mockV22Settings } from './mocks';

// 선택지 그림(2026-11-30 사용자 결정, docs/design/assets/Illustrations.md ‘선택지 그림’ 1~3번):
// O-11·S-11g 두 사람 사이 3지선다(2026-11-30 ‘같이 살아요’는 ‘연애 중이에요’로 합침)에 크레용 질감 물건 그림(열쇠 두 개, 반지 상자, 하트 두 개, 2026-11-30 사용자 수정).
// 파일이 들어오면 숨겨 두던 36px 자리가 다시 그려짐. 파일이 아직 없는 선택지는 자리째 없음(2026-11-15). 장식이라 alt 빈 값 + 칸은 aria-hidden, 뜻은 선택지 문구.
// 캡처: SHOTS=/tmp/shots 이면 choice-o11.png(-dark)·choice-s11g.png(-dark)를 남김

const NOW = new Date('2026-10-07T10:00:00+09:00');
const ART: [string, string][] = [
  ['결혼했어요', 'choice-married'],
  ['결혼 준비 중이에요', 'choice-engaged'],
  ['연애 중이에요', 'choice-dating'],
];
/** 그림 파일이 아직 없는 선택지(자리 숨김). 지금은 없음 */
const NO_ART: string[] = [];

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};

async function expectArt(page: Page) {
  await expect(page.locator('.hg-option--card')).toHaveCount(3);
  await expect(page.getByRole('radio', { name: '같이 살아요' })).toHaveCount(0);
  for (const [label, key] of ART) {
    const card = page.getByRole('radio', { name: label });
    const slot = card.locator('.hg-option__icon');
    await expect(slot).toBeVisible();
    expect(await slot.getAttribute('aria-hidden')).toBe('true');
    const img = slot.locator('img');
    await expect(img).toHaveCount(1);
    expect(await img.getAttribute('src')).toContain(key);
    expect(await img.getAttribute('alt')).toBe('');
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
      .toBeGreaterThan(0);
    // 문구 앞 36px 정사각
    const r = await slot.boundingBox();
    expect(Math.round(r?.width ?? 0)).toBe(36);
    expect(Math.round(r?.height ?? 0)).toBe(36);
    const label0 = await card.locator('.hg-option__label').boundingBox();
    expect((r?.x ?? 0) + (r?.width ?? 0)).toBeLessThanOrEqual(label0?.x ?? 0);
  }
  for (const label of NO_ART)
    await expect(page.getByRole('radio', { name: label }).locator('.hg-option__icon')).toHaveCount(
      0,
    );
}

const shot = async (page: Page, name: string, dark: boolean) => {
  const dir = process.env.SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${name}${dark ? '-dark' : ''}.png` });
};

test('O-11 두 사람 사이: 선택지 3개 모두 그림(36px, alt 빈 값), axe', async ({ page }, info) => {
  await page.clock.setFixedTime(NOW);
  await mockOnboarding(page, { now: NOW });
  await page.goto('/');
  await page.getByLabel('내 이름이나 애칭을 알려 주세요').fill('찬우');
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page.getByRole('heading', { name: '두 사람은 어떤 사이예요?' })).toBeVisible();
  await expectArt(page);
  await axe(page);
  await shot(page, 'choice-o11', info.project.name === 'dark');
});

function seed(db: MemDb) {
  Object.assign(db.me, {
    nickname: '찬우',
    employment: 'regular',
    monthly_income: 3_500_000,
    payday: 25,
    payday_last: false,
    allowance: 500_000,
    onboarding_step: 'O-67',
    onboarding_done_at: '2026-09-20T01:00:00Z',
    space_id: 'space-1',
  });
  db.space = {
    id: 'space-1',
    created_by: db.me.id,
    couple_state: 'connected',
    salary_mode: 'separate',
    joint_cycle_day: null,
    partner_nickname: '예빈',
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
}

test('S-11g 두 사람 사이(설정): O-11과 같은 그림, 고른 카드도 그림 그대로, axe', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await mockV22Settings(page, db, NOW);
  await page.goto('/settings/me/marriage');
  await expect(page.getByRole('heading', { name: '두 사람은 어떤 사이예요?' })).toBeVisible();
  await expect(page.getByRole('radio', { name: '결혼했어요' })).toBeChecked();
  await expectArt(page);
  await axe(page);
  await shot(page, 'choice-s11g', info.project.name === 'dark');
});

test('S-11g 옛 값 ‘같이 살아요’(living_together)는 ‘연애 중이에요’로 보임(2026-11-30 합침)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.space ?? {}, { marriage_status: 'living_together' });
  await mockV22Settings(page, db, NOW);
  await page.goto('/settings/me');
  await expect(page.getByText('연애 중이에요')).toBeVisible();
  await page.goto('/settings/me/marriage');
  await expect(page.getByRole('heading', { name: '두 사람은 어떤 사이예요?' })).toBeVisible();
  await expect(page.getByRole('radio', { name: '연애 중이에요' })).toBeChecked();
  await expectArt(page);
});
