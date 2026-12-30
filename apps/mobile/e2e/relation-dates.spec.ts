import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { emptyV22, type MemDb, mockOnboarding, mockV22Settings, seed } from './mocks';
import { pickDate } from './wheel';

// 두 사람 날짜(2026-12-10 사용자 결정 ‘날짜는 한 번만’): 연애 중 → O-12 연애를 시작한 날(꼭 입력),
// 결혼했어요·준비 중 → O-12b 결혼한 날·결혼식만(건너뛸 수 있음, O-12를 거치지 않음).
// S-11h에는 모든 사이에서 두 줄이 다 보이고, S-11 ‘연애를 시작한 날’ 줄은 늘 보임.
// 홈 머리는 늘 워드마크 하나(2026-12-10 D-day 없앰). 오늘 2026-10-07.
// 캡처: SHOTS=/tmp/shots 이면 dday-o-date.png, dday-home.png(좁은 창)

const NOW = new Date('2026-10-07T10:00:00+09:00');

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const heading = (page: Page, name: string) =>
  expect(page.getByRole('heading', { name })).toBeVisible();
const next = (page: Page) => page.getByRole('button', { name: '다음' }).click();
const shot = async (page: Page, name: string) => {
  const dir = process.env.SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
};

async function toRelation(page: Page) {
  await page.goto('/');
  await heading(page, '내 이름이나 애칭을 알려 주세요');
  await page.getByLabel('내 이름이나 애칭을 알려 주세요').fill('찬우');
  await next(page);
  await heading(page, '두 사람은 어떤 사이예요?');
}

test('결혼 준비 중: O-12 없이 바로 O-12b 결혼식(내일부터, ‘아직 안 정했어요’)', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  await toRelation(page);
  await page.getByRole('radio', { name: '결혼 준비 중이에요' }).click();
  // 2026-12-10 날짜 한 번만: 연애를 시작한 날은 묻지 않는다
  await expect(page.getByRole('heading', { name: '연애를 시작한 날은 언제예요?' })).toHaveCount(0);
  await heading(page, '결혼식은 언제예요?');
  await expect(page.getByRole('button', { name: '나중에 입력할게요' })).toHaveCount(0);
  await pickDate(page, '결혼식은 언제예요?', '2026-10-07');
  await expect(page.getByRole('alert')).toHaveText('내일부터의 날짜를 넣어 주세요');
  await axe(page);
  if (info.project.name === 'narrow') await shot(page, 'dday-o-date');
  await page.getByRole('button', { name: '아직 안 정했어요' }).click();
  await heading(page, '한 달 실수령액은 얼마예요?');
  expect(db.space).toMatchObject({ marriage_status: 'engaged', wedding_date: null });
  expect(db.space?.dating_start_date ?? null).toBe(null);
});

test('O-12b 결혼했어요: O-12 없이 결혼한 날만(오늘까지), 고르면 저장', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  await toRelation(page);
  await page.getByRole('radio', { name: '결혼했어요' }).click();
  // 2026-12-10 날짜 한 번만: 연애를 시작한 날은 묻지 않고(설정 S-11h에서 넣음) 결혼한 날만 묻는다
  await expect(page.getByRole('heading', { name: '연애를 시작한 날은 언제예요?' })).toHaveCount(0);
  await heading(page, '결혼한 날은 언제예요?');
  await expect(page.getByRole('button', { name: '아직 안 정했어요' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '나중에 입력할게요' })).toBeVisible();
  await pickDate(page, '결혼한 날은 언제예요?', '2026-10-20');
  await expect(page.getByRole('alert')).toHaveText('오늘까지의 날짜를 넣어 주세요');
  await pickDate(page, '결혼한 날은 언제예요?', '2025-05-17');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await axe(page);
  await next(page);
  await heading(page, '한 달 실수령액은 얼마예요?');
  expect(db.space).toMatchObject({ marriage_status: 'married', wedding_date: '2025-05-17' });
  expect(db.space?.dating_start_date ?? null).toBe(null);
});

test('O-12 연애 중: 연애를 시작한 날 다음 바로 O-31(O-12b 없음, O-30계 없음)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  await toRelation(page);
  await page.getByRole('radio', { name: '연애 중이에요' }).click();
  await pickDate(page, '연애를 시작한 날은 언제예요?', '2026-01-01');
  await next(page);
  await heading(page, '한 달 실수령액은 얼마예요?');
  expect(db.space).toMatchObject({ marriage_status: 'dating', dating_start_date: '2026-01-01' });
});

function seedSettings(db: MemDb) {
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
    joint_cycle_day: null,
    partner_nickname: '예빈',
    marriage_status: 'married',
    wedding_date: '2025-05-17',
    dating_start_date: null,
    partner_income: 2_500_000,
    base_day: 25,
    base_day_last: false,
  };
}

test('S-11: 연애를 시작한 날 줄은 늘 보이고(결혼했어요도), S-11h에서 꼭 입력 → 저장', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seedSettings(db);
  await mockV22Settings(page, db, NOW);
  await page.goto('/settings/me');
  const wedding = page.getByRole('button', { name: /^결혼한 날/ });
  // 2026-12-30: 보이는 날짜는 “2025. 5/17(토)”, 화면 읽기 이름은 긴 꼴 그대로
  await expect(wedding).toContainText('2025. 5/17(토)');
  await expect(wedding).toHaveAccessibleName(/2025년 5월 17일/);
  const row = page.getByRole('button', { name: /^연애를 시작한 날/ });
  // 2026-12-29: 값이 없으면 ‘날짜 정하기’ 같은 행동 문구를 값 자리에 두지 않고 ›만(설정 기준)
  await expect(row).not.toContainText('날짜 정하기');
  await expect(row.locator('.hg-listrow__value')).toHaveCount(0);
  await expect(wedding.or(row).locator('.hg-lead, img')).toHaveCount(0);
  await row.click();
  await expect(page).toHaveURL(/\/settings\/me\/wedding\?ask=dating$/);
  await heading(page, '연애를 시작한 날은 언제예요?');
  await expect(page.getByRole('button', { name: '저장하기' })).toBeDisabled();
  await expect(page.getByRole('button', { name: '나중에 입력할게요' })).toHaveCount(0);
  await axe(page);
  await pickDate(page, '연애를 시작한 날은 언제예요?', '2022-01-15');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(/\/settings\/me$/);
  expect(db.space).toMatchObject({
    marriage_status: 'married',
    wedding_date: '2025-05-17',
    dating_start_date: '2022-01-15',
  });
  await expect(row).toContainText('2022. 1/15(토)');
  await expect(row).toHaveAccessibleName(/2022년 1월 15일/);
});

test('홈 머리는 늘 워드마크 하나(2026-12-10 사용자 결정 “그냥 영어 로고 항상 고정”)', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'narrow');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.v22 = emptyV22();
  // 연애를 시작한 날이 있어도(예전에는 D-day가 보였음) 머리는 워드마크, 설정에도 ‘만난 지 보기’ 줄이 없다
  Object.assign(db.space ?? {}, { marriage_status: 'married', dating_start_date: '2026-01-01' });
  await page.goto('/settings');
  await expect(page.getByRole('switch', { name: '만난 지 보기' })).toHaveCount(0);
  await page.goto('/');
  const head = page.locator('.hg-frame__mhead');
  await expect(head.getByRole('img', { name: 'sweeTwo' })).toBeVisible();
  await expect(head.locator('.hg-mhead__dday')).toHaveCount(0);
  await expect(head).not.toContainText('D+');
  await axe(page);
  await shot(page, 'dday-home');
});

// 2026-12-08 사용자 결정 “이중으로 ‹ ›가 생기는 유아이가 별로다”:
// 달력 시트에서 연·월 칸을 펼치면 달 넘기는 ‹ ›는 숨고(자리는 그대로), 칸 안 연도 ‹ ›만 보인다
test('달력 시트: 연·월 칸을 펼치면 달 ‹ ›는 숨음(‹ ›가 두 줄로 겹치지 않음)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await mockOnboarding(page, { now: NOW });
  await toRelation(page);
  await page.getByRole('radio', { name: '연애 중이에요' }).click();
  await heading(page, '연애를 시작한 날은 언제예요?');
  await page.getByRole('button', { name: /^연애를 시작한 날은 언제예요\?, / }).click();
  const dlg = page.getByRole('dialog', { name: '연애를 시작한 날은 언제예요?' });
  const head = dlg.getByRole('button', { name: /연·월 고르기/ });
  const back = dlg.getByRole('button', { name: /^이전/ });
  await expect(back).toHaveCount(1);
  await expect(back).toHaveAccessibleName('이전 달');
  const headX = (await head.boundingBox())?.x;

  // 연·월 칸을 펼치면 ‹ ›는 한 줄만(칸 안 연도 것) — 달 ‹ ›는 자리만 남기고 숨는다
  await head.click();
  await expect(back).toHaveCount(1);
  await expect(back).toHaveAccessibleName('이전 해');
  await expect(dlg.locator('.hg-calsheet__head .hg-chevnav.is-hidden')).toHaveCount(2);
  expect((await head.boundingBox())?.x).toBe(headX); // 자리는 그대로라 제목이 안 움직임

  // 다시 접으면 달 ‹ ›가 돌아온다
  await head.click();
  await expect(back).toHaveCount(1);
  await expect(back).toHaveAccessibleName('이전 달');
});
