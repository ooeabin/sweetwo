import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { emptyV22, type MemDb, mockOnboarding, mockV22Settings, seed } from './mocks';
import { pickDate } from './wheel';

// 두 사람 날짜(2026-11-30 사용자 결정): O-12(O-11 다음 한 화면), S-11g → S-11h 같은 규칙, 홈 머리 D-day 한 줄.
// 홈 머리는 그림 + ‘D+n’ / ‘D-n’. 결혼했어요 = 결혼한 날(오늘까지), 결혼 준비 중이에요 = 결혼식(내일부터) + ‘아직 안 정했어요’ → 연애를 시작한 날,
// 연애 중이에요 = 연애를 시작한 날. ‘나중에 입력할게요’로 건너뜀. 오늘 2026-10-07.
// 캡처: SHOTS=/tmp/shots 이면 dday-o-date.png, dday-home-{married,engaged,dating}.png(좁은 창)

const NOW = new Date('2026-10-07T10:00:00+09:00');

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const heading = (page: Page, name: string) =>
  expect(page.getByRole('heading', { name })).toBeVisible();
const shot = async (page: Page, name: string) => {
  const dir = process.env.SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
};

async function toRelation(page: Page) {
  await page.goto('/');
  await heading(page, '내 이름이나 애칭을 알려 주세요');
  await page.getByLabel('내 이름이나 애칭을 알려 주세요').fill('찬우');
  await page.getByRole('button', { name: '다음' }).click();
  await heading(page, '두 사람은 어떤 사이예요?');
}

test('O-12 결혼 준비 중: 결혼식 → ‘아직 안 정했어요’ → 연애를 시작한 날, 저장하면 날짜 하나만', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  await toRelation(page);
  await page.getByRole('radio', { name: '결혼 준비 중이에요' }).click();
  await heading(page, '결혼식은 언제예요?');
  // 결혼식은 내일부터: 오늘을 고르면 안내 + 다음 막힘
  await pickDate(page, '결혼식은 언제예요?', '2026-10-07');
  await expect(page.getByRole('alert')).toHaveText('내일부터의 날짜를 넣어 주세요');
  await expect(page.getByRole('button', { name: '다음' })).toBeDisabled();
  await axe(page);
  await page.getByRole('button', { name: '아직 안 정했어요' }).click();
  await heading(page, '연애를 시작한 날은 언제예요?');
  await expect(page.getByRole('button', { name: '아직 안 정했어요' })).toHaveCount(0);
  await pickDate(page, '연애를 시작한 날은 언제예요?', '2024-03-02');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await axe(page);
  if (info.project.name === 'narrow') await shot(page, 'dday-o-date');
  await page.getByRole('button', { name: '다음' }).click();
  await heading(page, '같이 쓰는 생활비가 있어요?');
  expect(db.space).toMatchObject({
    marriage_status: 'engaged',
    wedding_date: null,
    dating_start_date: '2024-03-02',
  });
  // 뒤로 오면 저장한 쪽(연애를 시작한 날) 그대로
  await page
    .getByRole('button', { name: /^(뒤로|이전)(, 이전)?$/ })
    .first()
    .click();
  await heading(page, '연애를 시작한 날은 언제예요?');
});

test('O-12 결혼했어요: 결혼한 날은 오늘까지, 고르면 결혼한 날만 저장', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  await toRelation(page);
  await page.getByRole('radio', { name: '결혼했어요' }).click();
  await heading(page, '결혼한 날은 언제예요?');
  await expect(page.getByRole('button', { name: '아직 안 정했어요' })).toHaveCount(0);
  await pickDate(page, '결혼한 날은 언제예요?', '2026-10-20');
  await expect(page.getByRole('alert')).toHaveText('오늘까지의 날짜를 넣어 주세요');
  await pickDate(page, '결혼한 날은 언제예요?', '2025-05-17');
  await page.getByRole('button', { name: '다음' }).click();
  await heading(page, '같이 쓰는 생활비가 있어요?');
  expect(db.space).toMatchObject({
    marriage_status: 'married',
    wedding_date: '2025-05-17',
    dating_start_date: null,
  });
});

test('O-12 연애 중: ‘나중에 입력할게요’면 날짜 없이 다음', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  await toRelation(page);
  await page.getByRole('radio', { name: '연애 중이에요' }).click();
  await heading(page, '연애를 시작한 날은 언제예요?');
  await page.getByRole('button', { name: '나중에 입력할게요' }).click();
  await heading(page, '같이 쓰는 생활비가 있어요?');
  expect(db.space).toMatchObject({ marriage_status: 'dating', dating_start_date: null });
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
    salary_mode: 'joint',
    joint_cycle_day: null,
    partner_nickname: '예빈',
    marriage_status: 'married',
    wedding_date: '2025-05-17',
    partner_income: 2_500_000,
    base_day: 25,
    base_day_last: false,
  };
}

test('S-11g → S-11h: 연애 중이에요로 바꾸면 연애를 시작한 날을 묻고, 설정에 줄이 보임', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seedSettings(db);
  await mockV22Settings(page, db, NOW);
  await page.goto('/settings/me/marriage');
  await page.getByRole('radio', { name: '연애 중이에요' }).click();
  await expect(page).toHaveURL(/\/settings\/me\/wedding\?status=dating$/);
  await heading(page, '연애를 시작한 날은 언제예요?');
  await expect(page.getByRole('button', { name: '나중에 입력할게요' })).toBeVisible();
  await axe(page);
  await pickDate(page, '연애를 시작한 날은 언제예요?', '2024-03-02');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(/\/settings\/me$/);
  expect(db.space).toMatchObject({
    marriage_status: 'dating',
    wedding_date: null,
    dating_start_date: '2024-03-02',
  });
  await expect(page.getByRole('button', { name: /^연애를 시작한 날/ })).toContainText(
    '2024년 3월 2일',
  );
  await expect(page.getByRole('button', { name: /^결혼한 날/ })).toHaveCount(0);
});

// 2026-11-30 사용자 수정: 보이는 글은 ‘D+n’ / ‘D-n’(시작한 날 = D+1) 15/700 ink, 앞에 크레용 그림 24px(장식,
// 결혼했어요·결혼식 전 = 결혼반지, 연애 중 = 하트 두 개), 화면 읽기는 뜻 문장
const HOME: [string, Record<string, unknown>, string, string, string][] = [
  [
    'married',
    { marriage_status: 'married', wedding_date: '2025-05-17' },
    'D+509',
    '결혼한 지 509일째',
    'choice-married',
  ],
  [
    'engaged',
    { marriage_status: 'engaged', wedding_date: '2027-01-09' },
    'D-94',
    '결혼식까지 94일 남았어요',
    'choice-married',
  ],
  [
    'dating',
    { marriage_status: 'dating', wedding_date: null, dating_start_date: '2026-01-01' },
    'D+280',
    '만난 지 280일째',
    'choice-dating',
  ],
];
for (const [name, space, shown, said, art] of HOME)
  test(`홈 머리 D-day(좁은 창 워드마크 자리): ${shown} = ${said}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'narrow');
    await page.clock.setFixedTime(NOW);
    const db = await mockOnboarding(page, { now: NOW });
    seed(db);
    db.v22 = emptyV22();
    Object.assign(db.space ?? {}, space);
    await page.goto('/');
    const head = page.locator('.hg-frame__mhead');
    const line = head.locator('.hg-mhead__dday');
    await expect(line.locator('[aria-hidden="true"]')).toHaveText(shown);
    await expect(line.locator('.hg-sr')).toHaveText(said);
    // 15/700 ink 하나(오렌지 강조 없음)
    await expect(line).toHaveCSS('font-size', '15px');
    await expect(line.locator('.hg-mhead__dday-num')).toHaveCount(0);
    // 앞 그림: 크레용 선택지 그림 24px, 장식(alt 빈 값)
    const img = line.locator('img');
    expect(await img.getAttribute('src')).toContain(art);
    expect(await img.getAttribute('alt')).toBe('');
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
      .toBeGreaterThan(0);
    expect(Math.round((await img.boundingBox())?.width ?? 0)).toBe(24);
    await expect(head.getByRole('img', { name: 'sweeTwo' })).toHaveCount(0);
    await axe(page);
    await shot(page, `dday-home-${name}`);
  });

test('홈 머리: 두 사람 날짜가 없으면 워드마크 그대로', async ({ page }, info) => {
  test.skip(info.project.name !== 'narrow');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.v22 = emptyV22();
  Object.assign(db.space ?? {}, { marriage_status: 'dating', wedding_date: null });
  await page.goto('/');
  const head = page.locator('.hg-frame__mhead');
  await expect(head.getByRole('img', { name: 'sweeTwo' })).toBeVisible();
  await expect(head.locator('.hg-mhead__dday')).toHaveCount(0);
});
