import { goOffline, goOnline } from './offline';
import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { homeTaskTexts } from './home-tasks';
import { chanwoo, mockOnboarding, seed } from './mocks';

// 앱 기본 틀(19): ⌘K 검색 화면(바로 하기, 저금 항목 찾기), Ctrl+1~4 탭, Ctrl+N·‘추가’ 메뉴, 좁은 창 + 버튼,
// 오프라인 띠, 연결 해제 대기 띠.
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');

test('검색 화면(⌘K): 바로 하기, 저금 항목 찾기 → 저금 항목 상세(W-10), Esc 닫기', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'narrow');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-12-07 ADR 0013: 서랍 ‘초대하기’ 줄은 혼자 쓰기(solo)에서 보인다
  Object.assign(db.space ?? {}, { couple_state: 'solo', partner_nickname: null });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+k');
  const dialog = page.getByRole('dialog', { name: '검색' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('option', { name: /월 수입날 확인하기/ })).toBeVisible();
  await expect(dialog.getByRole('option', { name: /금액 가리기/ })).toBeVisible();
  await expect(dialog.getByRole('option', { name: /저축·투자 추가/ })).toBeVisible();
  await axe(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: '검색' }).click();
  await page.getByRole('combobox', { name: '검색' }).fill('내 집');
  await expect(dialog.getByRole('option', { name: '내 집 마련' })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/salary\/items\/goal-h$/);
  // 찾는 게 없으면 빈 상태
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('combobox', { name: '검색' }).fill('없는 이름');
  await expect(page.getByText('맞는 결과가 없어요')).toBeVisible();
});

test('Ctrl+2 월 수입 탭, Ctrl+N 홈은 추가 메뉴, 월 수입 탭은 저금 추가', async ({ page }, info) => {
  test.skip(info.project.name === 'narrow');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-12-07 ADR 0013: 서랍 ‘초대하기’ 줄은 혼자 쓰기(solo)에서 보인다
  Object.assign(db.space ?? {}, { couple_state: 'solo', partner_nickname: null });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+n');
  const menu = page.getByRole('menu', { name: '추가' });
  await expect(menu.getByRole('menuitem', { name: '자산·부채' })).toBeVisible();
  await menu.getByRole('menuitem', { name: '경조사·기념일' }).click();
  await expect(page).toHaveURL(/\/calendar\/add/);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+2');
  await expect(page).toHaveURL(/\/salary$/);
  // 2026-12-18 사용자 결정: W-02 제목은 보고 있는 달(“9월 수입 체크”), 서랍 줄 이름은 그대로
  await expect(page.getByRole('heading', { name: /수입 체크$/ }).first()).toBeVisible();
  await page.keyboard.press('ControlOrMeta+n');
  await expect(page).toHaveURL(/\/salary\/items\/new/);
});

test('오프라인 띠, 연결 해제 대기 띠(받은 사람 → S-12d), 맨 위 띠는 하나만(오프라인 먼저)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.space ?? {}, { couple_state: 'unlink_pending', partner_nickname: '예빈' });
  db.partner = {
    id: 'yebin',
    nickname: '예빈',
    side: 'bride',
    employment: 'regular',
    monthly_income: 2_700_000,
    payday: 10,
    payday_last: false,
    allowance: 270_000,
  };
  db.unlinks.push({
    id: 'u1',
    space_id: 'space-1',
    requested_by: 'yebin',
    partner_id: chanwoo.id,
    status: 'pending',
    deadline: '2026-10-20',
    requested_at: '2026-10-06T01:00:00Z',
  });
  await page.goto('/');
  // 받은 사람 띠는 요청 문구(2026-11-11 D5), 요청한 사람만 “연결 해제를 기다리고 있어요”
  await expect(page.getByText('예빈님이 연결 해제를 요청했어요')).toBeVisible();
  await expect(page.getByText('연결 해제를 기다리고 있어요')).toHaveCount(0);
  await expect(page.getByText('10월 20일에 해제돼요')).toBeVisible();
  await goOffline(page);
  // 받아 둔 화면이 있으면 13-9 “오프라인 / 마지막 저장 {시각}”(2026-11-12 S6-17)
  await expect(page.getByText('마지막 저장', { exact: false })).toBeVisible();
  // 맨 위 띠는 하나만, 오프라인이 먼저(2026-11-11 QA 4구간 D3): 해제 대기 띠는 다시 연결되면 보임
  await expect(page.getByText('10월 20일에 해제돼요')).toHaveCount(0);
  await expect(page.locator('.hg-body__banners .hg-banner')).toHaveCount(1);
  await goOnline(page);
  await expect(page.getByText('연결이 끊겼어요')).toHaveCount(0);
  await expect(page.getByText('10월 20일에 해제돼요')).toBeVisible();
  await page.getByRole('button', { name: '확인하기', exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/couple\/unlink\/review$/);
});

test('없는 주소(13 공통 상태 19번): “찾는 화면이 없어요” + 홈으로 가기', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/calendar/nowhere/really');
  await expect(page.getByRole('heading', { name: '찾는 화면이 없어요' })).toBeAttached();
  await expect(page.getByText('지워졌거나 주소가 바뀌었어요')).toBeVisible();
  await expect(page.getByText(/Unexpected Application Error/)).toHaveCount(0);
  await axe(page);
  await page.getByRole('button', { name: '홈으로 가기' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('좁은 창 머리(2026-11-09 홈 허브): 홈은 워드마크 + 알림 + 메뉴, 하단 탭 막대·+ 버튼 없음, 다른 메뉴는 ‹ 홈으로 + 제목', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'narrow');
  test.setTimeout(60_000);
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-12-07 ADR 0013: 초대 자리(띠·서랍 줄)를 보는 사람은 연결을 끊고 혼자 쓰는 사람(solo)이다
  Object.assign(db.space ?? {}, { couple_state: 'solo', partner_nickname: null });
  // 홈 머리는 늘 워드마크 하나(2026-12-10 D-day 없앰, relation-dates.spec)
  Object.assign(db.space ?? {}, { wedding_date: null });
  await page.goto('/');
  const head = page.locator('.hg-frame__mhead');
  // 홈: 워드마크, h1은 화면 읽기용 “홈” 하나, 바탕은 회색(hg-frame--alt)
  await expect(head.getByRole('img', { name: 'sweeTwo' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1, name: '홈' })).toBeAttached();
  await expect(page.locator('.hg-frame')).toHaveClass(/hg-frame--alt/);
  // 오른쪽은 알림, 메뉴 차례(2026-12-01 설정 톱니는 서랍 줄로). 검색·두 사람 아바타 없음. 누르는 칸 44px 이상
  await expect(head.getByRole('button')).toHaveCount(2);
  expect(
    await head
      .getByRole('button')
      .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))),
    // 2026-12-01 사용자 결정: 설정은 머리 톱니에서 서랍 맨 아래 줄로(아이콘 둘만)
  ).toEqual(['알림', '메뉴']);
  await expect
    .poll(() =>
      head
        .getByRole('button')
        .evaluateAll((els) =>
          Math.min(
            ...els.map((e) =>
              Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height),
            ),
          ),
        ),
    )
    .toBeGreaterThanOrEqual(44);
  // 머리에 설정 톱니 없음(2026-12-01 서랍 줄로 옮김)
  await expect(head.getByRole('button', { name: '설정', exact: true })).toHaveCount(0);
  await expect(head.locator('.hg-avatar')).toHaveCount(0);
  // 하단 탭 막대와 + 버튼은 없음
  await expect(page.locator('.hg-dock, .hg-fab')).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: '월 수입', exact: true }).locator('visible=true'),
  ).toHaveCount(0);
  expect(await homeTaskTexts(page)).toContain('같이 모을 사람을 초대해 보세요');
  await axe(page);

  // 다른 메뉴 첫 화면: ‹(홈으로) + 머리 제목 h1, 워드마크·알림·메뉴 없음, ‹ → 홈
  for (const [name, url] of [
    ['이번 달 수입 체크', '/salary'],
    ['자산 관리', '/assets'],
    ['달력', '/calendar'],
    ['설정', '/settings'],
  ] as const) {
    await page.goto(url);
    await expect(head.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(head.getByRole('img', { name: 'sweeTwo' })).toHaveCount(0);
    await expect(head.getByRole('button')).toHaveCount(1);
    // 2026-11-17: ‹ 왼쪽 + 제목 가운데(17px), 2026-11-23 바탕 기준: 머리 높이 56 모든 화면 같음
    // 2026-11-25: 첫 로딩 뼈대(CS-05) → 본문으로 바뀌며 머리가 다시 그려질 수 있어 자리를 잡을 때까지 다시 잰다
    const vw = page.viewportSize()?.width ?? 375;
    await expect
      .poll(async () => {
        const box = await head.getByRole('heading', { level: 1 }).boundingBox();
        return box ? Math.abs(box.x + box.width / 2 - vw / 2) : 999;
      })
      .toBeLessThanOrEqual(2);
    await expect(head.getByRole('heading', { level: 1 })).toHaveCSS('font-size', '17px');
    expect((await head.boundingBox())?.height).toBe(56);
    await head.getByRole('button', { name: '홈으로' }).click();
    await expect(page).toHaveURL(/\/$/);
  }
  // 바탕(2026-11-24 ‘홈 빼고 흰 바탕’ + 2026-12-04 W-02 종이 체크리스트): 회색은 홈·W-01t·W-02 종이,
  // 자산 관리·캘린더는 흰 바탕. 뼈대도 같은 바탕이라(2026-12-08 뼈대 모양 점검) 뼈대가 지나간 뒤에 잰다
  await page.goto('/salary');
  await expect(page.locator('.hg-skel')).toHaveCount(0);
  await expect(page.locator('.hg-w02paper').first()).toBeVisible();
  await expect(page.locator('.hg-frame')).toHaveClass(/hg-frame--alt/);
  await page.goto('/assets');
  await expect(page.locator('.hg-skel')).toHaveCount(0);
  await expect(page.locator('.hg-frame')).not.toHaveClass(/hg-frame--alt/);
});

test('메뉴 서랍(Drawer, 2026-11-09): 줄 묶음, 지금 화면 굵게, 줄 → 화면(뒤로 = 홈), Esc·✕·막으로 닫힘', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'narrow');
  test.setTimeout(180_000);
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-12-07 ADR 0013: 서랍 ‘초대하기’ 줄은 혼자 쓰기(solo)에서 보인다
  Object.assign(db.space ?? {}, { couple_state: 'solo', partner_nickname: null });
  await page.goto('/');
  // 불러오는 중 틀이 홈 틀로 바뀐 뒤(☰ 버튼이 새로 그려짐)
  await expect(page.locator('.hg-inchero')).toBeVisible();
  const menuBtn = page.getByRole('button', { name: '메뉴', exact: true });
  await expect(menuBtn).toHaveAttribute('aria-expanded', 'false');
  await menuBtn.click();
  const drawer = page.getByRole('dialog', { name: '메뉴' });
  await expect(drawer).toBeVisible();
  await expect(menuBtn).toHaveAttribute('aria-expanded', 'true');
  // 2026-11-16 2단: 월 수입·자산 관리·캘린더 + 늘 펼친 하위 줄 / 초대하기(합류 전) / 도움말·설정(보여 줄 공지가 없으면 ‘공지’ 줄 없음, 설정은 2026-12-01 머리 톱니에서 옮김).
  // ‘홈’·‘문의’·버전·알림 종은 없음. 묶음 3개
  await expect(drawer.locator('.hg-drawer__item')).toHaveText([
    '월 수입',
    '이번 달 수입 체크',
    '월 수입 계획 템플릿',
    '지난 달 모아보기',
    '자산 관리',
    // 2026-11-30 ‘자산·부채’ 줄 없앰: 자산 관리 첫 화면(F-01)이 한 장 목록
    '자산 순위',
    '캘린더',
    '달력',
    '선물 기록',
    '초대하기',
    '도움말',
    // 2026-12-01 사용자 결정: 설정은 머리 톱니에서 서랍 맨 아래 줄로(도움말 아래)
    '설정',
  ]);
  await expect(drawer.locator('.hg-drawer__sub')).toHaveCount(6);
  await expect(drawer.locator('.hg-drawer__item-icon')).toHaveCount(2);
  await expect(
    drawer.getByRole('button', { name: '도움말', exact: true }).locator('.hg-ico--circle-help'),
  ).toBeVisible();
  await expect(
    drawer.getByRole('button', { name: '설정', exact: true }).locator('.hg-ico--settings'),
  ).toBeVisible();
  // 강약 기준 적용 1차 ‘공통’(2026-11-27): 맨 위 층 줄(묶음 이름·초대하기·도움말) 15/700 ink, 하위 줄 15/400 ink-2
  for (const name of ['월 수입', '초대하기', '도움말', '설정']) {
    const top = drawer.getByRole('button', { name, exact: true });
    await expect(top).toHaveCSS('font-size', '15px');
    await expect(top).toHaveCSS('font-weight', '700');
  }
  const firstSub = drawer.locator('.hg-drawer__sub').first();
  await expect(firstSub).toHaveCSS('font-size', '15px');
  await expect(firstSub).toHaveCSS('font-weight', '400');
  await expect(drawer.locator('.hg-drawer__group')).toHaveCount(3);
  // 2026-11-18: ‘저축·투자’ 줄은 W-01 월급 계획 템플릿 안 묶음으로 합쳐 없앰
  // 2026-12-01: ‘설정’은 서랍 맨 아래 줄로 들어옴(머리 톱니에서 옮김)
  await expect(drawer.getByRole('button', { name: '설정', exact: true })).toHaveCount(1);
  for (const name of ['홈', '문의', '우리 둘', '내 정보', '알림', '저축·투자'])
    await expect(drawer.getByRole('button', { name, exact: true })).toHaveCount(0);
  const profile = drawer.getByRole('button', { name: '찬우, 내 정보' });
  await expect(profile).toHaveText('찬우');
  await expect(profile).toHaveCSS('border-top-width', '0px');
  await expect(profile.locator('img')).toHaveAttribute('src', /avatar-cat-yellow/);
  await expect(profile.locator('.hg-avatar')).toHaveCSS('width', '40px');
  await expect(profile.locator('.hg-ico')).toHaveCount(0);
  expect((await profile.boundingBox())?.y).toBeLessThan(
    (await drawer.getByRole('button', { name: '월 수입', exact: true }).boundingBox())?.y ?? 0,
  );
  // 홈에서 열어 지금 화면 줄 없음
  await expect(drawer.locator('[aria-current="page"]')).toHaveCount(0);
  // 하위 줄 누르는 칸 44px 이상, 머리 줄보다 들여씀
  const sub = drawer.getByRole('button', { name: '월 수입 계획 템플릿', exact: true });
  const head = drawer.getByRole('button', { name: '월 수입', exact: true });
  expect((await sub.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  const padLeft = (el: Element) => parseFloat(getComputedStyle(el).paddingLeft);
  expect(await sub.evaluate(padLeft)).toBeGreaterThan(await head.evaluate(padLeft));
  await expect(drawer.getByRole('button', { name: '닫기' })).toBeVisible();
  await axe(page);
  // ✕로 닫힘, 포커스는 ☰로
  await drawer.getByRole('button', { name: '닫기' }).click();
  await expect(drawer).toHaveCount(0);
  await expect(menuBtn).toBeFocused();
  // 막을 누르면 닫힘
  await menuBtn.click();
  await page.mouse.click(10, 400);
  await expect(drawer).toHaveCount(0);

  // 줄 → 화면, 뒤로 가면 홈
  for (const [name, url] of [
    ['월 수입', /\/salary$/],
    ['이번 달 수입 체크', /\/salary$/],
    ['월 수입 계획 템플릿', /\/salary\/plan$/],
    ['지난 달 모아보기', /\/salary\/archive$/],
    ['자산 관리', /\/assets$/],
    ['자산 순위', /\/assets\/rank$/],
    ['캘린더', /\/calendar$/],
    ['달력', /\/calendar$/],
    ['선물 기록', /\/calendar\/gifts$/],
    // 혼자 쓰기(solo)는 S-12에서 ‘새로 초대하기·다시 연결’을 고른다(합류 전만 ?invite=1로 코드를 바로 만듦)
    ['초대하기', /\/settings\/couple$/],
    ['도움말', /\/settings\/help$/],
    ['찬우, 내 정보', /\/settings\/me$/],
  ] as const) {
    await menuBtn.click();
    await drawer.getByRole('button', { name, exact: true }).click();
    await expect(page).toHaveURL(url);
    await expect(drawer).toHaveCount(0);
    // 화면 이름 = 서랍 줄 이름(2026-11-18): 서랍 하위 줄로 간 화면의 머리 제목이 줄 이름과 같음(탭 머리 줄은 탭 첫 화면 이름)
    const same = [
      '월 수입 계획 템플릿',
      '지난 달 모아보기',
      '자산 순위',
      '달력',
      '선물 기록',
      '도움말',
    ];
    if (same.includes(name))
      await expect(page.getByRole('heading', { name, exact: true, level: 1 })).toBeVisible();
    // 2026-12-18 사용자 결정: W-02 머리 제목만 보고 있는 달(“12월 수입 체크”)
    if (name === '이번 달 수입 체크')
      await expect(page.getByRole('heading', { name: /월 수입 체크$/, level: 1 })).toBeVisible();
    if (name === '찬우, 내 정보')
      await expect(
        page.getByRole('heading', { name: '내 정보', exact: true, level: 1 }),
      ).toBeVisible();
    // 서랍은 홈에서 쌓으므로 뒤로 = 홈
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.hg-inchero')).toBeVisible();
  }
  // S-20 도움말 안에 문의·앱 정보가 있음(서랍 ‘문의’·버전을 뺀 자리)
  await page.goto('/settings/help');
  await expect(page.getByRole('button', { name: /문의하기/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /내 문의/ })).toBeVisible();

  // 날짜 없는 사람(각자): ‘이번 달 월급 체크’ 줄 없음
  Object.assign(db.me, { payday_none: true, payday: null });
  await page.goto('/');
  await expect(page.locator('.hg-hubtile').first()).toBeVisible();
  await menuBtn.click();
  await expect(drawer.getByRole('button', { name: '이번 달 수입 체크', exact: true })).toHaveCount(
    0,
  );
  await expect(
    drawer.getByRole('button', { name: '월 수입 계획 템플릿', exact: true }),
  ).toBeVisible();
  await expect(drawer.getByRole('button', { name: '지난 달 모아보기', exact: true })).toBeVisible();
  Object.assign(db.me, { payday_none: false, payday: 25 });

  // 볼 공지가 있으면 ‘공지’ 줄(도움말 위)
  db.notices.push({
    id: 'n-drawer',
    kind: 'notice',
    title: '새 기능 안내',
    body: '',
    importance: 'normal',
    platforms: ['desktop', 'web'],
  });
  await page.goto('/');
  await expect(page.locator('.hg-inchero')).toBeVisible();
  await menuBtn.click();
  // 안 읽은 노출 중 공지가 있으면 새 알림 점(화면 읽기 글자 “새 공지”)
  // 공지는 서랍을 연 뒤에 받아 오므로 올 때까지 기다림(한 번 읽고 비교하지 않음)
  await expect(drawer.locator('.hg-drawer__group').last().locator('.hg-drawer__item')).toHaveText([
    '공지 새 공지',
    '도움말',
    '설정', // 2026-12-01 머리 톱니에서 옮김
  ]);
  await expect(drawer.locator('.hg-drawer__dot')).toHaveCount(1);
  // 누르면 앱 안 공지 화면 N-04(웹사이트 릴리스 노트가 아님)
  await drawer.getByRole('button', { name: /^공지/ }).click();
  await expect(page).toHaveURL(/\/notices$/);
  await expect(page.getByRole('heading', { name: '공지', level: 1 })).toBeVisible();
  db.notices.length = 0;

  // 합류하면 ‘초대하기’ 없음
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
  db.partner = {
    id: 'yebin',
    nickname: '예빈',
    monthly_income: 2_700_000,
    payday: 10,
    payday_last: false,
  };
  await page.goto('/');
  await expect(page.locator('.hg-inchero')).toBeVisible();
  await menuBtn.click();
  // 연결 중: 서랍에는 ‘우리 둘’도 ‘초대하기’도 없음: 묶음 2개(메뉴 3개 + 하위 줄 / 도움말)
  await expect(drawer.getByRole('button', { name: '우리 둘', exact: true })).toHaveCount(0);
  await expect(drawer.getByRole('button', { name: '초대하기' })).toHaveCount(0);
  await expect(drawer.locator('.hg-drawer__group')).toHaveCount(2);
  // 해제 대기: 없음
  Object.assign(db.space ?? {}, { couple_state: 'unlink_pending' });
  await page.reload();
  await expect(page.locator('.hg-inchero')).toBeVisible();
  await menuBtn.click();
  await expect(drawer.getByRole('button', { name: '초대하기' })).toHaveCount(0);
  await expect(drawer.locator('.hg-drawer__group')).toHaveCount(2);
  // 혼자 쓰기(2026-11-16): ‘초대하기’ 한 줄, 누르면 S-12(코드 자동 만들기 없이)
  Object.assign(db.space ?? {}, { couple_state: 'solo', partner_nickname: null });
  await page.reload();
  await expect(page.locator('.hg-inchero')).toBeVisible();
  await menuBtn.click();
  await expect(drawer.locator('.hg-drawer__group')).toHaveCount(3);
  await drawer.getByRole('button', { name: '초대하기' }).click();
  await expect(page).toHaveURL(/\/settings\/couple$/);
});

test('메뉴 서랍 키보드만으로(2026-11-09): Enter로 열고, Tab은 서랍 안에서 돌고, Esc로 닫으면 ☰로 포커스, ‘동작 줄이기’면 미끄러짐 없음', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'narrow');
  await page.clock.setFixedTime(NOW);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-12-07 ADR 0013: 서랍 ‘초대하기’ 줄은 혼자 쓰기(solo)에서 보인다
  Object.assign(db.space ?? {}, { couple_state: 'solo', partner_nickname: null });
  await page.goto('/');
  // 불러오는 중 틀이 홈 틀로 바뀐 뒤(☰ 버튼이 새로 그려짐)
  await expect(page.locator('.hg-inchero')).toBeVisible();
  const menuBtn = page.getByRole('button', { name: '메뉴', exact: true });
  await menuBtn.focus();
  await page.keyboard.press('Enter');
  const drawer = page.getByRole('dialog', { name: '메뉴' });
  await expect(drawer).toBeVisible();
  await expect(drawer).toBeFocused();
  expect(
    await page.locator('.hg-drawer').evaluate((el) => getComputedStyle(el).animationName),
  ).toBe('none');
  // 앞으로 Tab: 닫기 → 내 프로필 → 월 수입 → 이번 달 수입 체크 … 설정 → 다시 닫기
  const inside = () => page.evaluate(() => !!document.activeElement?.closest('.hg-drawer'));
  const focused = () => page.evaluate(() => document.activeElement?.textContent ?? '');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(drawer.getByRole('button', { name: '찬우, 내 정보' })).toBeFocused();
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('월 수입');
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('이번 달 수입 체크');
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Tab');
    expect(await inside()).toBe(true);
  }
  await page.keyboard.press('Shift+Tab');
  expect(await inside()).toBe(true);
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(menuBtn).toBeFocused();
  // 줄을 키보드로 골라 이동
  await page.keyboard.press('Enter');
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: '자산 관리', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/assets$/);
});

test('메뉴 서랍(2026-11-11 QA 4구간 S4-09·S4-15·S4-20): 열린 동안 뒤 화면 inert + 스크롤 잠금, 줄 묶음 이름은 “메뉴 목록”, 넓은 창이 되면 닫힘', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'narrow');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-12-07 ADR 0013: 서랍 ‘초대하기’ 줄은 혼자 쓰기(solo)에서 보인다
  Object.assign(db.space ?? {}, { couple_state: 'solo', partner_nickname: null });
  await page.goto('/');
  await expect(page.locator('.hg-inchero')).toBeVisible();
  await page.getByRole('button', { name: '메뉴', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: '메뉴' });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('navigation', { name: '메뉴 목록' })).toBeVisible();
  expect(
    await page.evaluate(() => ({
      inert: !!document.querySelector('.hg-frame')?.closest('[inert]'),
      drawerInert: !!document.querySelector('.hg-drawer')?.closest('[inert]'),
      overflow: getComputedStyle(document.body).overflow,
    })),
  ).toEqual({ inert: true, drawerInert: false, overflow: 'hidden' });
  await axe(page);
  // 넓은 창(태블릿 가로)이 되면 닫히고 뒤 화면이 돌아옴
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(drawer).toHaveCount(0);
  expect(
    await page.evaluate(() => ({
      inert: !!document.querySelector('.hg-frame')?.closest('[inert]'),
      overflow: getComputedStyle(document.body).overflow,
    })),
  ).toEqual({ inert: false, overflow: 'visible' });
});

test('+ 버튼(FAB) 없음, 화면 안 ‘+ … 추가’ 줄(2026-11-09): 월 수입 W-02에는 없음(W-01 저축·투자 묶음 끝), 자산·부채 목록 끝, 캘린더 고른 날 줄 아래', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.assets.push({
    id: 'a1',
    side: 'asset',
    grp: 'cash',
    kind: 'bank',
    name: '생활비 통장',
    amount: 3_000_000,
    principal: null,
    owner: 'person',
    owner_user_id: chanwoo.id,
    visibility: 'all',
    status: 'held',
    created_by: chanwoo.id,
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-10-01T00:00:00Z',
    deleted_at: null,
  });
  // 월급 W-02에는 추가가 없음(2026-11-18), 추가는 W-01 저축·투자 묶음 끝
  await page.goto('/salary');
  await expect(page.locator('.hg-fab, .hg-dock')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /추가/ })).toHaveCount(0);
  await page.goto('/salary/plan/current');
  await page.getByRole('button', { name: '+ 저축·투자 추가' }).click();
  await expect(page).toHaveURL(/\/salary\/items\/new/);
  // 자산 관리(2026-12-22 ‘폴더만 추가’): F-01의 ‘+ 자산 추가’는 폴더 고르기 시트를 열고,
  // 파일은 폴더 안 ‘+ 파일 추가’로 넣는다
  await page.goto('/assets');
  await page
    .getByRole('region', { name: '자산', exact: true })
    .getByRole('button', { name: '자산 추가', exact: true })
    .click();
  await expect(page.getByRole('dialog', { name: '어떤 폴더를 추가할까요?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto('/assets/items?grp=cash');
  await page.getByRole('button', { name: '파일 추가' }).first().click();
  // 2026-12-22: 평소에는 종류 시트, 처음 입력하는 사람(공개 범위를 아직 안 고름)은 추가 화면(F-03)
  await expect(
    page
      .getByRole('dialog', { name: '어떤 파일을 추가할까요?' })
      .or(page.getByRole('heading', { name: '자산 추가' })),
  ).toBeVisible();
  // 캘린더 Y-04: 좁은 창은 고른 날 줄 아래 ‘+ 일정 추가’ 하나(2026-12-01 사용자 결정으로
  // ‘다가오는 일정’ 머리에서 옮김), 넓은 창은 제목 줄 ‘+ 일정 추가’
  await page.goto('/calendar');
  await expect(
    page.getByRole('region', { name: '다가오는 일정' }).getByRole('button', { name: '일정 추가' }),
  ).toHaveCount(0);
  if ((info.project.use.viewport?.width ?? 1280) < 768)
    await page.locator('.hg-cal__agenda').getByRole('button', { name: '일정 추가' }).click();
  else await page.getByRole('button', { name: '+ 일정 추가', exact: true }).click();
  await expect(page).toHaveURL(/\/calendar\/add/);
});

test('포커스 테두리(2026-11-11): 손가락·마우스로 서랍을 닫아 ☰로 포커스가 돌아와도 테두리 없음, 키보드(Tab)면 보임', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'narrow');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-12-07 ADR 0013: 서랍 ‘초대하기’ 줄은 혼자 쓰기(solo)에서 보인다
  Object.assign(db.space ?? {}, { couple_state: 'solo', partner_nickname: null });
  await page.goto('/');
  await expect(page.locator('.hg-inchero')).toBeVisible();
  const menuBtn = page.getByRole('button', { name: '메뉴', exact: true });
  const ring = () => menuBtn.evaluate((el) => getComputedStyle(el).outlineStyle);
  await menuBtn.click();
  const drawer = page.getByRole('dialog', { name: '메뉴' });
  await expect(drawer).toBeVisible();
  // 서랍 안 첫 칸에도 테두리 없음
  const focusedRing = () =>
    page.evaluate(() =>
      document.activeElement ? getComputedStyle(document.activeElement).outlineStyle : 'none',
    );
  expect(await focusedRing()).toBe('none');
  await drawer.getByRole('button', { name: '닫기' }).click();
  await expect(drawer).toBeHidden();
  await expect(menuBtn).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-input', 'pointer');
  expect(await ring()).toBe('none');
  // 키보드로 옮기면 테두리 보임
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(page.locator('html')).toHaveAttribute('data-input', 'keyboard');
  await expect(menuBtn).toBeFocused();
  expect(await ring()).toBe('solid');
});
