import { test, expect, type Locator, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { chanwoo, type MemDb, mockOnboarding, seed } from './mocks';
import { fillAmount } from './form';
import { checkRow } from './w02-row';

// 큰 그림 자리(docs/design/assets/Illustrations.md 1번 표). 상태 그림과 같은 크기 맞춤(덩치 62%·긴 변 88%, 288px + @2x 192px).
// 2026-12-14 사용자 결정 ‘큰 그림 v2’:
// - empty-cat(로그인 히어로와 같은 검정 고양이, 다크 파일 있음) = EmptyState 기본 120px + CS-19 상태 화면 96px
// - empty-trash(휴지통) = S-21 빈 휴지통만(EmptyState `art`)
// - done-sold(연두 꼬리표 + 흰 체크) = F-04b DoneMark 96px
// - status-unlinked(사슬 고리) = S-12h 96px, 문구는 제목 + 한 줄
// - W-12 달성 축하 = 그 저축·투자 항목의 그림 큰 파일(saving-*-lg, 직접 정한 이름은 saving-custom-lg) DoneMark 96px
// - S-18 처리 중 = 그림 대신 처리 중 막대(BusyBar, role="progressbar")
// 장식이라 alt 빈 값.

// 라이트 파일 → 다크 파일 순서로 보므로 시작은 늘 라이트(dark 프로젝트에서도 같게)
test.use({ colorScheme: 'light' });

const NOW = new Date('2026-10-07T10:00:00+09:00');

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};

/** 큰 그림 한 장: 파일 이름, @2x srcset, alt 빈 값, 실제로 읽힘, 정사각 크기(다크 파일이 있으면 지금 보이는 한 장) */
async function expectArt(img: Locator, key: string, size: number) {
  await expect(img).toHaveCount(1);
  await expect(img).toBeVisible();
  expect(await img.getAttribute('src')).toContain(`${key}@2x`);
  expect(await img.getAttribute('srcset')).toMatch(new RegExp(`${key}@2x.*2x, .*${key}[.-].*3x`));
  expect(await img.getAttribute('alt')).toBe('');
  await expect
    .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
    .toBeGreaterThan(0);
  // 톡 커짐(hg-pop)이 끝난 크기
  await expect
    .poll(async () => {
      const b = await img.boundingBox();
      return [Math.round(b?.width ?? 0), Math.round(b?.height ?? 0)];
    })
    .toEqual([size, size]);
}

async function home(page: Page) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  return db;
}

/** 다크 파일이 있는 그림(hg-illu로 두 장을 감쌈): 지금 테마에 보이는 한 장 */
const shown = (page: Page, cls: string) =>
  page.locator(`.${cls}.hg-illu > img:visible, img.${cls}:visible`);

async function setDark(page: Page) {
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
}

test('CS-19 없는 주소: 상태 화면 자리(AuthLayout 96px)에 empty-cat이 제목 위, 다크는 -dark 파일, axe', async ({
  page,
}) => {
  await home(page);
  await page.goto('/calendar/nowhere/really');
  await expect(page.getByRole('button', { name: '홈으로 가기' })).toBeVisible();
  const img = shown(page, 'hg-auth__art');
  await expectArt(img, 'empty-cat', 96);
  expect(await img.getAttribute('src')).not.toContain('empty-cat-dark');
  const h = await page.getByRole('heading').first().boundingBox();
  const r = await img.boundingBox();
  expect((r?.y ?? 0) + (r?.height ?? 0)).toBeLessThanOrEqual(h?.y ?? 0);
  await axe(page);
  await setDark(page);
  await expectArt(shown(page, 'hg-auth__art'), 'empty-cat-dark', 96);
  await axe(page);
});

test('EmptyState 기본(S-19a 문의 없음): empty-cat 120px, 휴지통 그림 아님, axe', async ({
  page,
}) => {
  await home(page);
  await page.goto('/settings/help/inquiries');
  const img = shown(page, 'hg-empty__art');
  await expectArt(img, 'empty-cat', 120);
  await axe(page);
});

test('EmptyState(S-21 빈 휴지통): 화면 그림 empty-trash 120px이 제목 위, axe', async ({ page }) => {
  await home(page);
  await page.goto('/settings/trash');
  const img = page.locator('img.hg-empty__art');
  await expectArt(img, 'empty-trash', 120);
  const t = await page.locator('.hg-empty__title').boundingBox();
  const r = await img.boundingBox();
  expect((r?.y ?? 0) + (r?.height ?? 0)).toBeLessThanOrEqual(t?.y ?? 0);
  await axe(page);
});

test('S-12h 연결이 해제됐어요: status-unlinked 96px + 한 줄 문구, axe', async ({ page }) => {
  await home(page);
  await page.goto('/settings/couple/unlinked');
  await expect(page.getByRole('heading', { name: '연결이 해제됐어요' })).toBeVisible();
  await expect(page.getByText('내 월급 계획과 저축·투자, 자산은 그대로예요')).toBeVisible();
  await expect(page.getByText(/같이 쓰던 것만|다시 연결할 수 있어요/)).toHaveCount(0);
  await expectArt(page.locator('img.hg-auth__art'), 'status-unlinked', 96);
  await axe(page);
});

test('F-04b 팔았어요 결과: done-sold 96px, axe', async ({ page }) => {
  const db = await home(page);
  const base = {
    side: 'asset',
    principal: null,
    owner: 'person',
    owner_user_id: db.me.id,
    created_by: db.me.id,
    visibility: 'all',
    status: 'held',
    deleted_at: null,
    maturity_date: null,
  };
  db.assets.push(
    { ...base, id: 'a-bank', grp: 'cash', kind: 'bank', name: '입출금 통장', amount: 3_000_000 },
    {
      ...base,
      id: 'a-stock',
      grp: 'invest',
      kind: 'stock',
      name: '찬우 주식',
      amount: 10_000_000,
      principal: 8_000_000,
      created_at: '2026-01-10T00:00:00Z',
    },
  );
  await page.goto('/assets/a-stock/sold');
  await fillAmount(page, '받은 금액', 11_000_000);
  await page.getByRole('button', { name: '입력하기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '팔았어요' }).first()).toBeVisible();
  await expectArt(page.locator('img.hg-doneart'), 'done-sold', 96);
  await axe(page);
});

function achievable(db: MemDb, name = '가전 바꾸기') {
  db.goals.push({
    id: 'goal-tv',
    template: 'custom',
    name,
    kind: 'once',
    priority: 2,
    target_amount: 300_000,
    other_held: 0,
    deadline: null,
    status: 'active',
    achieved_seen: [],
    owner_user_id: null,
    created_by: chanwoo.id,
    visibility: 'all',
    details: {},
    closed_at: null,
    deleted_at: null,
    created_at: '2026-06-01T00:00:00Z',
  });
  const sp = db.splits[0];
  if (!sp) throw new Error('seed');
  sp.split_line.push({
    id: 'split-1-line-tv',
    split_id: 'split-1',
    kind: 'saving',
    goal_id: 'goal-tv',
    user_id: null,
    name: null,
    amount: 300_000,
    sort: 2,
  });
  (db.checklists[0]?.pay_check_line as Record<string, unknown>[]).push({
    id: 'split-1-line-tv-c',
    split_id: 'split-1',
    kind: 'saving',
    goal_id: 'goal-tv',
    user_id: null,
    name: null,
    amount: 300_000,
    planned: 300_000,
    actual: null,
    state: 'wait',
    sort: 2,
    checked_by: null,
    checked_at: null,
  });
  db.goalStory = { months: 4, together: 0 };
}

for (const [name, key] of [
  ['목돈', 'saving-lump-lg'],
  ['가전 바꾸기', 'saving-custom-lg'],
] as const)
  test(`W-12 달성 축하(${name}): 항목 그림 ${key} 96px, 움직이는 그림 없음, axe`, async ({
    page,
  }) => {
    const db = await home(page);
    achievable(db, name);
    await page.goto('/salary');
    await checkRow(page, name);
    await expect(page).toHaveURL(/\/salary\/items\/goal-tv\/achieved(\?from=checklist)?$/);
    await expect(page.getByText('4개월 만에 모았어요')).toBeVisible();
    const img = shown(page, 'hg-doneart');
    await expectArt(img, key, 96);
    await expect(page.locator('img[src*="celebrate"]')).toHaveCount(0);
    await expect(page.locator('.hg-motion')).toHaveCount(0);
    await axe(page);
    if (key === 'saving-custom-lg') {
      await setDark(page);
      await expectArt(shown(page, 'hg-doneart'), 'saving-custom-lg-dark', 96);
    }
  });

test('S-18 내보내기 처리 중: 그림 대신 처리 중 막대(progressbar, 중립 색), axe', async ({
  page,
}) => {
  await home(page);
  // 파일을 만드는 동안(처리 중 화면)을 붙잡아 두려고 내보내기 자료 하나를 답하지 않음
  await page.route('**/rest/v1/care_record*', () => new Promise<void>(() => undefined));
  await page.goto('/settings/data?export=mine');
  const bar = page.getByRole('progressbar', { name: '파일 만드는 중' });
  await expect(bar).toBeVisible();
  await expect(page.getByText('파일을 만들고 있어요')).toBeVisible();
  await expect(page.locator('.hg-busy img, .hg-busy__art')).toHaveCount(0);
  const b = await bar.boundingBox();
  expect(Math.round(b?.height ?? 0)).toBe(8);
  // 채움은 ink-2(오렌지 아님)
  const fill = await bar.evaluate((el) => getComputedStyle(el, '::after').backgroundColor);
  const ink2 = await bar.evaluate((el) => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--ink-2)';
    el.appendChild(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  });
  expect(fill).toBe(ink2);
  expect(await bar.evaluate((el) => getComputedStyle(el, '::after').animationName)).toBe(
    'hg-busybar',
  );
  await axe(page);
});

test('S-18 처리 중 막대: 동작 줄이기면 멈춤', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await home(page);
  await page.route('**/rest/v1/care_record*', () => new Promise<void>(() => undefined));
  await page.goto('/settings/data?export=mine');
  const bar = page.getByRole('progressbar', { name: '파일 만드는 중' });
  await expect(bar).toBeVisible();
  expect(await bar.evaluate((el) => getComputedStyle(el, '::after').animationName)).toBe('none');
});
