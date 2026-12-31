import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { homeTask, homeTaskTexts } from './home-tasks';
import { chanwoo, emptyV22, type MemDb, mockOnboarding, seed } from './mocks';

// 구역 1 홈 점검(2026-11-20, 19 H-04·H-10·H-16·H-06·H-08, 25 S-20): 사용자 결정 7건 중 홈·도움말 5건
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');
const care = (o: Record<string, unknown>) => ({
  id: 'c-1',
  category: 'couple',
  kind: 'custom',
  name: '어머니 생신',
  member_id: null,
  side: null,
  date_rule: 'solar_yearly',
  month: 10,
  day: 14,
  leap: false,
  once_on: null,
  budget: 300_000,
  carer: 'together',
  alerts: [30, 7],
  status: 'todo',
  status_on: null,
  memo: null,
  secret: false,
  auto: null,
  auto_moves: true,
  created_by: chanwoo.id,
  created_at: '2026-09-01T00:00:00Z',
  ...o,
});

async function open(page: Page, prep?: (db: MemDb) => void, url = '/') {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.v22 = emptyV22();
  prep?.(db);
  await page.goto(url);
  return db;
}
const asset = (o: Record<string, unknown>) => ({
  id: 'a1',
  side: 'asset',
  grp: 'deposit',
  kind: 'deposit',
  name: '공동 예금',
  amount: 30_000_000,
  principal: null,
  owner: 'joint',
  owner_user_id: null,
  visibility: 'all',
  status: 'held',
  deleted_at: null,
  ...o,
});

test('H-04 자산 관리 타일: 이름표 “합산 순자산”, 마이너스 그대로, ‘자산 / 부채’ 줄은 없앰(2026-11-23), 금액 가리기면 값 가림', async ({
  page,
}) => {
  await open(page, (d) => {
    d.assets.push(
      asset({}),
      asset({
        id: 'd1',
        side: 'debt',
        grp: 'credit',
        kind: 'credit_loan',
        name: '대출',
        amount: 50_000_000,
      }),
    );
  });
  const tile = page.getByRole('button', { name: /^자산 관리/ });
  await expect(tile.locator('.hg-hubtile__sub')).toHaveText('합산 순자산');
  // 2026-12-01 사용자 결정: 반 칸 타일 값만 짧은 표기(11 공통 6장 예외 표). 화면 읽기 이름은 원 단위 전체
  await expect(tile.locator('.hg-hubtile__value')).toHaveText('−2,000만 원');
  await expect(tile).toHaveAccessibleName(/−20,000,000원/);
  await expect(tile.locator('.hg-hubtile__foot')).toHaveCount(0);
  // 2026-12-14 사용자 결정 ‘자산 관리도 배경 맞춰’: 홈에 오렌지 포인트 상자는 없다(흰 상자 셋 + 옅은 그림자)
  await expect(tile).not.toHaveClass(/hg-hubtile--point/);
  await axe(page);
  await page.evaluate(() => localStorage.setItem('sweetwo.masked', '1'));
  await page.reload();
  await expect(page.locator('.hg-inchero__income')).toHaveText('•••가려진 금액');
  await expect(page.locator('.hg-inchero__title')).not.toContainText('3,500,000');
  const masked = page.getByRole('button', { name: /^자산 관리/ });
  await expect(masked.locator('.hg-hubtile__value')).toHaveText('•••');
  await expect(masked.locator('.hg-hubtile__foot')).toHaveCount(0);
});

test('H-04 자산 0개면 기존 동기 문구 그대로(이름표·작은 줄 없음)', async ({ page }) => {
  await open(page);
  const tile = page.getByRole('button', { name: /^자산 관리/ });
  await expect(tile).toContainText('자산을 입력해 볼까요?'); // 2026-12-14 UX 라이팅 점검(다음 행동으로)
  await expect(tile.locator('.hg-hubtile__foot')).toHaveCount(0);
});

// 2026-12-14 사용자 제보 “캘린더 영역에 다가오는 날 보여 주는데 아래 영역에서 또 보여 줌”:
// H-16 다가오는 날 상자를 없앴다(캘린더 타일 H-08이 같은 목록의 첫 항목을 이미 보여 준다).
// 전체 목록은 달력(Y-04)에서 본다
test('H-16 다가오는 날 상자는 없앰: 캘린더 타일 한 곳에서만 보여 준다', async ({ page }) => {
  await open(page, (d) => {
    d.cares.push(
      care({ id: 'c-mom' }),
      care({
        id: 'c-100',
        name: '사귄 지 100일',
        date_rule: 'once',
        month: null,
        day: null,
        once_on: '2026-10-30',
      }),
    );
  });
  await expect(page.locator('.hg-hubup')).toHaveCount(0);
  await expect(page.getByText('다가오는 날')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^캘린더/ })).toContainText(
    /어머니 생신\s*10\/14\(수\) D-7/,
  );
  await expect(page.locator('.hg-hubband')).toHaveCount(0);
  await axe(page);
  await page.getByRole('button', { name: /^캘린더/ }).click();
  await expect(page).toHaveURL(/\/calendar$/);
});

test('일정이 없으면 캘린더 타일은 가장 가까운 공휴일(2026-12-17 사용자 결정)', async ({ page }) => {
  await open(page, (db) => {
    db.holidays.push(
      { date: '2026-10-03', name: '개천절', kind: 'holiday' }, // 지난 날은 안 씀
      { date: '2026-10-09', name: '한글날 (대체)', kind: 'substitute' },
      { date: '2026-12-25', name: '성탄절', kind: 'holiday' },
    );
  });
  // 가장 가까운 공휴일 하나, 대체공휴일 꼬리말은 떼고 D-day로
  await expect(page.getByRole('button', { name: /^캘린더/ })).toContainText(
    /한글날\s*10\/9\(금\) D-2/,
  );
  await expect(page.locator('.hg-hubup')).toHaveCount(0);
});

test('일정도 공휴일도 없을 때만 캘린더 타일은 “기념일을 입력해 보세요”', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('button', { name: /^캘린더/ })).toContainText(
    '기념일을 입력해 보세요',
  );
  await expect(page.locator('.hg-hubup')).toHaveCount(0);
});

test('S-20 도움말: 기본 탭 “자주 묻는 질문” 대표 5개 + 묶음 탭 5개, 탭을 고르면 그 묶음만, 검색하면 탭을 무시', async ({
  page,
}) => {
  await open(page, undefined, '/settings/help');
  // 2026-11-23 칩 줄 → 밑줄 탭(LineTabs): 첫 탭 ‘자주 묻는 질문’ + 묶음 5개
  const tabs = page.getByRole('tablist', { name: '묶음' }).getByRole('tab');
  await expect(tabs).toHaveText([
    '자주 묻는 질문',
    '시작하기',
    '둘이 쓰기',
    '쓰는 법',
    '기기와 보안',
    '데이터와 계정',
  ]);
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  const qs = page.locator('.hg-acc__q');
  await expect(qs).toHaveCount(5);
  await expect(qs.first()).toContainText('통장을 연결하지 않나요?');
  await axe(page);
  await tabs.nth(2).click();
  await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
  await axe(page);
  await expect(qs.first()).toContainText('파트너는 어떻게 초대하나요?');
  expect(await qs.count()).toBeGreaterThan(1);
  await expect(page.getByRole('button', { name: '통장을 연결하지 않나요?' })).toHaveCount(0);
  // 검색은 탭을 무시하고 전체에서
  const search = page.getByRole('searchbox', { name: '자주 묻는 질문에서 찾기' });
  await search.fill('통장을 연결');
  await expect(page.getByRole('button', { name: '통장을 연결하지 않나요?' })).toBeVisible();
  await search.fill('수입 체크');
  await page.getByRole('button', { name: '앱이 돈을 옮겨 주나요?' }).click();
  await expect(page.getByText(/적금 500,000원을 체크해도 통장이나 적금 잔액은 바뀌지 않아요/)).toBeVisible();
  await search.fill('');
  await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
  // 첫 탭을 누르면 기본으로
  await tabs.first().click();
  await expect(qs).toHaveCount(5);
  // 문의·약관·버전 상자는 그대로
  await expect(page.getByRole('button', { name: '문의하기' })).toBeVisible();
  await expect(page.getByRole('button', { name: '버전' })).toBeVisible();
});

// 구역 1 홈 케이스 점검(2026-11-20, 19 H-06 5c·11a, H-10, H-12(2026-11-26 없앰), H-16, W-12)
test('H-06 롤링 띠: 할 일이 둘 이상이면 한 띠에 줄이 쌓이고 오른쪽 “1/n”, 읽기 이름 “공지와 할 일 n개”, 누르면 시트', async ({
  page,
}) => {
  await open(page, (d) => {
    d.cares.push(care({ day: 12 }), care({ id: 'c-next', name: '결혼기념일' }));
    Object.assign(d.space ?? {}, { couple_state: 'solo', partner_nickname: null });
  });
  const band = page.locator('.hg-hubband').first();
  await expect(band).toBeVisible();
  const texts = await homeTaskTexts(page);
  expect(texts.length).toBeGreaterThan(1);
  // 2026-12-29: 시트를 닫고 홈이 다시 그려지는 사이에 띠 문장을 읽어 CI에서 간헐로 깨졌다.
  // 문장이 할 일 목록 안에 있는지로 확인한다(띠는 늘 그중 가장 앞선 하나를 보여 준다)
  // 2026-12-31 ‘홈 띠 롤링’: 모든 줄이 띠 안에 쌓여 있고(4초마다 한 줄씩 올라감), 오른쪽 “1/n”, 꺾쇠 없음
  await expect(band.locator('.hg-hubband__track .hg-hubband__text')).toHaveCount(texts.length);
  await expect(band.locator('.hg-hubband__count')).toContainText(`/${texts.length}`);
  await expect(band.locator('.hg-ico--chevron-right')).toHaveCount(0);
  await expect(band.getByRole('button', { name: `공지와 할 일 ${texts.length}개` })).toBeVisible();
  // 이동 글자(“초대하기”, “확인하기”)는 묶음 띠에 없음
  await expect(band).not.toContainText('초대하기');
  await axe(page);
  await band.click();
  await expect(page.getByRole('dialog', { name: '할 일' })).toBeVisible();
});

test('홈 순서: 월 수입 상자 → 할 일 띠 → 자산 관리·캘린더 타일', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, (d) => {
    d.cares.push(care({ id: 'c-mom', day: 12 }), care({ id: 'c-next', name: '결혼기념일' }));
  });
  await expect(page.locator('.hg-hubtile')).toHaveCount(2);
  await expect(page.locator('.hg-together')).toHaveCount(0);
  const top = (sel: string) =>
    page
      .locator(sel)
      .first()
      .evaluate((el) => el.getBoundingClientRect().top);
  await expect(page.locator('.hg-hubband')).toContainText('결혼기념일');
  await expect(page.locator('.hg-hubband')).not.toContainText('어머니 생신');
  expect(await top('.hg-hubband')).toBeGreaterThan(await top('.hg-inchero'));
  expect(await top('.hg-inchero')).toBeLessThan(await top('.hg-hubtile'));
  await expect(page.locator('.hg-hubup')).toHaveCount(0);
});

test('H-12 결혼 준비 메모 상자는 없앰(2026-11-26 사용자 결정): 결혼 준비 중이어도 홈에 그리지 않음', async ({
  page,
}) => {
  await open(page, (d) => {
    Object.assign(d.space ?? {}, { marriage_status: 'engaged', wedding_date: '2027-03-01' });
  });
  await expect(page.locator('.hg-inchero')).toBeVisible();
  await expect(page.getByText(/결혼 준비 메모/)).toHaveCount(0);
  await expect(page.getByText('+ 사용할 곳 메모 추가')).toHaveCount(0);
  await expect(page.locator('.hg-hubtile.hg-hub__wide')).toHaveCount(0);
});

// 달성 띠(5c) 검사는 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’로 그 띠와 함께 없앰

test('모으는 저금이 하나도 없고 그만 모은 것이 있으면 H-10이 없고 띠 “다음엔 뭘 모을까요?” → W-01 저축·투자 묶음', async ({
  page,
}) => {
  await open(page, (d) => {
    Object.assign(d.me, { onboarding_done_at: '2026-08-01T00:00:00Z' });
    for (const g of d.goals) Object.assign(g, { closed_at: '2026-10-01T00:00:00Z' });
  });
  await expect(page.locator('.hg-hub')).toBeVisible();
  await expect(page.locator('.hg-together')).toHaveCount(0);
  expect(await homeTaskTexts(page)).toContain('다음엔 뭘 모을까요?');
  await (await homeTask(page, '다음엔 뭘 모을까요?')).click();
  await expect(page).toHaveURL(/\/salary\/plan\/[^/?#]+\?from=home#saving$/);
});

test('홈 월 수입 영역의 고양이 그림과 이동 줄 둘, 타일은 값 강조', async ({ page }) => {
  await open(page, (d) => {
    d.cares.push(care({}));
    d.assets.push(asset({}));
  });
  const font = (sel: string) =>
    page
      .locator(sel)
      .first()
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return `${s.fontSize}/${s.fontWeight}`;
      });
  expect(await font('.hg-hubtile__title')).toBe('15px/400');
  expect(await font('.hg-inchero__income')).toBe('28px/700');
  // 2026-12-15 할 일 띠가 이 영역 안으로 들어와 그림이 둘이라(고양이 + 띠 확성기) 머리 그림만 본다
  const heroArt = page.locator('.hg-inchero__art');
  await expect(heroArt).toHaveCount(1);
  await expect(heroArt).toHaveAttribute('src', /hero-income-cats/);
  await expect(heroArt).toHaveAttribute('alt', '');
  expect(await font('.hg-inccard .hg-inccard__name')).toBe('15px/700');
  expect(await font('.hg-inccard .hg-inccard__val')).toBe('13px/400');
  const colors = await page
    .locator('.hg-inccard__val')
    .evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).color));
  expect(colors).toHaveLength(2);
  expect(colors[0]).toBe(colors[1]);
  const month = page.locator('.hg-inccard').first();
  await expect(month.locator('.hg-inccard__name')).toHaveText('수입 체크');
  await expect(month.locator('.hg-inccard__val')).toHaveText('5개 남음');
  await expect(month.locator('.hg-inccard__bar')).toHaveCount(0);
  await expect(page.locator('.hg-inccard').nth(1).locator('.hg-inccard__bar')).toHaveCount(0);
  // 이름과 상태는 같은 줄
  const center = (selector: string) =>
    month.locator(selector).evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return rect.y + rect.height / 2;
    });
  expect(
    Math.abs((await center('.hg-inccard__name')) - (await center('.hg-inccard__status'))),
  ).toBeLessThan(1);
  const assets = page.getByRole('button', { name: /^자산 관리/ });
  expect(
    await assets.locator('.hg-hubtile__sub').evaluate((el) => getComputedStyle(el).fontSize),
  ).toBe('13px');
  expect(
    await assets.locator('.hg-hubtile__value').evaluate((el) => getComputedStyle(el).fontWeight),
  ).toBe('700');
  const cal = page.getByRole('button', { name: /^캘린더/ });
  await expect(cal.locator('.hg-hubtile__value')).toHaveText('어머니 생신');
  await expect(cal.locator('.hg-hubtile__sub')).toHaveText('10/14(수) D-7');
  const assetValue = assets.locator('.hg-hubtile__value');
  const assetSub = assets.locator('.hg-hubtile__sub');
  const calendarValue = cal.locator('.hg-hubtile__value');
  await expect(calendarValue).toHaveCSS('font-size', '17px');
  await expect(assetValue).toHaveCSS('font-size', '17px');
  await expect(assetSub).toHaveText('합산 순자산');
  const [assetBox, calendarBox] = await Promise.all([
    assetValue.boundingBox(),
    calendarValue.boundingBox(),
  ]);
  expect(calendarBox?.y).toBe(assetBox?.y);
  const plan = page.getByRole('button', { name: /^월 수입 계획/ });
  await expect(month.locator('img')).toHaveCount(0);
  await expect(plan.locator('img')).toHaveCount(0);
  for (const [tile, file, count] of [
    [assets, 'hub-assets-folder', 3],
    [cal, 'hub-calendar-page', 1],
  ] as const) {
    const icon = tile.locator('.hg-hubtile__heading .hg-hubtile__art');
    await expect(icon).toHaveCSS('width', '24px');
    const art = tile.locator('img');
    await expect(art).toHaveCount(count);
    for (const image of await art.all()) {
      await expect(image).toHaveAttribute('src', new RegExp(file));
      await expect(image).toHaveAttribute('alt', '');
    }
  }
  await axe(page);
});

// 반 칸 타일 안쪽은 어느 폭에서나 다른 상자와 같은 24(360 미만 좌우 8 예외는 없앰),
for (const [amount, text, lines] of [
  [42_000_000, '4,200만 원', 1],
  [150_000_000, '1억 5,000만 원', 1],
] as const)
  test(`320px 반 칸 타일 자산 관리 금액 “${text}”(안쪽 12)`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await open(page, (d) => {
      d.assets.push(asset({ amount }));
    });
    const tile = page.getByRole('button', { name: /^자산 관리/ });
    const value = tile.locator('.hg-hubtile__value');
    await expect(value).toHaveText(text);
    const v = await value.evaluate((el) => {
      const s = getComputedStyle(el);
      return { size: s.fontSize, weight: s.fontWeight, h: el.getBoundingClientRect().height };
    });
    expect(v).toEqual({ size: '15px', weight: '700', h: 22 * lines });
    expect(await tile.evaluate((el) => getComputedStyle(el).paddingLeft)).toBe('12px');
  });

test('375px 반 칸 타일도 좌우 여백 16 안에 제목과 아이콘을 배치', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, (d) => {
    d.assets.push(asset({}));
  });
  const tile = page.getByRole('button', { name: /^자산 관리/ });
  await expect(tile.locator('.hg-hubtile__value')).toBeVisible();
  expect(await tile.evaluate((el) => getComputedStyle(el).paddingLeft)).toBe('16px');
});
