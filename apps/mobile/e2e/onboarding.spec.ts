import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { fakeBridge, fb, pressHardwareBack } from './fake-bridge';
import { type MemDb, mockOnboarding, mockRealtime } from './mocks';
import { events } from './analytics';
import { pickDate } from './wheel';

// 온보딩 v4(docs/spec/16·17 ‘온보딩 ② v4’, ADR 0013, 2026-12-07):
// O-03 → O-11(3지선다) → O-12 또는 O-12b(날짜 한 번만, 2026-12-10) → O-31 → O-32(날짜 없음) → O-55 알림에서 끝 ‘다음’
// → A-06 앱 잠금 권장(앱) → 합류 대기 O-70. O-06 초대 화면 없음, 첫 확인 목록은 다음 월급날(소급 없음).
// 첫 저금 W-11과 O-07 초대 시트는 온보딩에서 없앰(템플릿도 저축·투자도 둘이 합류한 뒤 같이 만든다).
// 찬우가 처음 시작하고 예빈은 아직 미합류. 기획서 예시: 실수령 350만, 월급날 25일. 오늘 2026-10-07.

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const heading = (page: Page, name: string | RegExp) =>
  expect(page.getByRole('heading', { name })).toBeVisible();
const next = (page: Page) => page.getByRole('button', { name: '다음' }).click();
const radio = (page: Page, name: string | RegExp) => page.getByRole('radio', { name }).click();
const amount = (page: Page) => page.getByLabel('한 달 실수령액은 얼마예요?');
const back = (page: Page) =>
  page
    .getByRole('button', { name: /^(뒤로|이전)(, 이전)?$/ })
    .first()
    .click();
const NOW = new Date('2026-10-07T10:00:00+09:00');

/**
 * 두 사람 날짜 한 번만(2026-12-10 사용자 결정): 결혼했어요 → 결혼한 날(‘나중에 입력할게요’),
 * 결혼 준비 중 → 결혼식(‘아직 안 정했어요’), 연애 중 → 연애를 시작한 날(꼭 입력)
 */
async function skipDate(page: Page, relation = '결혼했어요') {
  if (relation === '결혼했어요') {
    await heading(page, '결혼한 날은 언제예요?');
    await page.getByRole('button', { name: '나중에 입력할게요' }).click();
  } else if (relation === '결혼 준비 중이에요') {
    await heading(page, '결혼식은 언제예요?');
    await page.getByRole('button', { name: '아직 안 정했어요' }).click();
  } else {
    await heading(page, '연애를 시작한 날은 언제예요?');
    await pickDate(page, '연애를 시작한 날은 언제예요?', '2024-03-02');
    await next(page);
  }
}

/** O-03 → O-11(두 사람 사이) → 날짜 한 번(건너뛰거나 입력) → O-31 */
async function start(page: Page, relation = '결혼했어요') {
  await page.goto('/');
  await heading(page, '내 이름이나 애칭을 알려 주세요');
  await page.getByLabel('내 이름이나 애칭을 알려 주세요').fill('찬우');
  await next(page);
  await heading(page, '두 사람은 어떤 사이예요?');
  await radio(page, relation);
  await skipDate(page, relation);
  await heading(page, '한 달 실수령액은 얼마예요?');
}

/** O-31 350만 → O-32 25일 → O-55 */
async function salary(page: Page, won = '3500000') {
  await amount(page).fill(won);
  await next(page);
  await heading(page, '매달 며칠에 수입이 들어오나요?');
  await next(page);
  await heading(page, /알려 드릴까요\?$/);
}

// 2026-12-07 ADR 0013: 온보딩은 사이·날짜·월급·월급날까지만 받고 월급 계획 템플릿·첫 저축·투자를 만들지 않는다.
// 마지막 질문(O-55) 다음은 늘 합류 대기(O-70)이고(2026-12-10 O-60 준비 끝 없앰), 상대가 합류해야 홈으로 들어간다.
test('결혼했어요: 이름부터 준비 끝까지(템플릿·첫 확인 목록 없음) → 합류 대기(O-70) → 합류하면 홈, 분석 이벤트', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  const ev = events(page);
  await page.goto('/');
  await heading(page, '내 이름이나 애칭을 알려 주세요');
  await expect(page.getByRole('progressbar', { name: '온보딩 진행' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: '뒤로' })).toHaveCount(0);
  await axe(page);
  await page.getByLabel('내 이름이나 애칭을 알려 주세요').fill('찬우');
  await next(page);
  // O-11 3지선다(2026-11-30 ‘같이 살아요’는 ‘연애 중이에요’로 합침), 미리 고른 값 없음
  await heading(page, '두 사람은 어떤 사이예요?');
  for (const n of ['결혼했어요', '결혼 준비 중이에요', '연애 중이에요'])
    await expect(page.getByRole('radio', { name: n })).not.toBeChecked();
  await expect(page.getByRole('radio', { name: '같이 살아요' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '같이 쓸 사람을 초대할까요?' })).toHaveCount(0);
  await axe(page);
  await radio(page, '결혼했어요');
  // 2026-12-10 사용자 결정: 결혼했어요면 결혼한 날만 묻고 연애를 시작한 날은 묻지 않는다
  await heading(page, '결혼한 날은 언제예요?');
  await expect(page.getByRole('heading', { name: '연애를 시작한 날은 언제예요?' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '나중에 입력할게요' })).toBeVisible();
  await axe(page);
  await skipDate(page);
  // O-30계(관리 형태 세 질문)는 없음(2026-11-30 ADR 0011): O-12b 다음 바로 O-31
  await heading(page, '한 달 실수령액은 얼마예요?');
  await expect(page.getByRole('heading', { name: '같이 쓰는 생활비가 있어요?' })).toHaveCount(0);
  await expect(amount(page)).toBeFocused();
  // 공개 고지 한 줄과 ‘바꾸기’ 없음(2026-12-01)
  await expect(page.getByText('월 수입은 파트너와 같이 봐요')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '바꾸기' })).toHaveCount(0);
  // 2026-12-31 사용자 확정 시안: 제목 아래 두 줄 + 빈 칸 자리표시 “금액 입력”
  await expect(page.getByText('파트너가 합류하면 이 금액을 함께 봐요.')).toBeVisible();
  await expect(page.getByText('수입이 없으면 0원을 입력해 주세요.')).toBeVisible();
  await expect(amount(page)).toHaveAttribute('placeholder', '금액 입력');
  await amount(page).fill('3500000');
  await axe(page);
  await next(page);
  await heading(page, '매달 며칠에 수입이 들어오나요?');
  // 매달 금액이 같으면 날짜 없음 선택지 없음
  await expect(page.getByText('날짜가 정해져 있지 않아요')).toHaveCount(0);
  await next(page);
  // O-55: 날짜 있음(오늘 10/7, 첫 월급날 10/25 일요일 → 23일 금요일로 앞당김, 2026-11-16 B2)
  await heading(page, '10월 23일 아침에 수입일을 알려 드릴까요?');
  // 실제로 앞당겼을 때만 도움말(2026-12-31)
  await expect(page.getByText('25일이 일요일이라 앞당겨 알려 드려요.')).toBeVisible();
  // 2026-12-29 경조사 미리 알림을 없애 보조 줄도 없다
  await expect(page.getByText('경조사 일주일 전에도 알려 드려요')).toHaveCount(0);
  await axe(page);
  // 2026-12-10 사용자 결정: O-55는 진행 막대 단계에서 뺀다(값을 받는 질문이 아님). 뒤로는 그대로
  await expect(page.getByRole('progressbar', { name: '온보딩 진행' })).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: /^(뒤로|이전)(, 이전)?$/ }).first(),
  ).toBeVisible(); // 넓은 창은 아래 ‘이전’, 좁은 창은 머리 ‹
  // 2026-12-10 사용자 결정: O-60 준비 끝 화면을 없애 O-55에서 바로 합류 대기(O-70)로 간다
  await page.getByRole('button', { name: '나중에 할게요' }).click();
  await expect(page).toHaveURL(/\/onboarding\/o-70$/);
  await expect(page.getByRole('heading', { name: '찬우님, 준비가 끝났어요' })).toHaveCount(0);
  expect(db.me.onboarding_done_at).toBeTruthy();

  expect(db.me).toMatchObject({ nickname: '찬우', monthly_income: 3_500_000, payday: 25 });
  expect(db.space).toMatchObject({ marriage_status: 'married' });
  expect(db.rpc).not.toContain('request_mode_change');
  // 2026-12-07 ADR 0013: 월급 계획 템플릿은 온보딩에서 만들지 않는다(둘이 합류한 뒤 같이 만든다)
  expect(db.splits).toHaveLength(0);
  expect(db.rpc).not.toContain('save_split');
  // 소급 없음: 첫 확인 목록도 만들지 않음
  expect(db.checklists).toHaveLength(0);
  expect(db.rpc).not.toContain('start_checklist');

  await heading(page, '파트너를 기다리고 있어요');
  // 제목 위 기다리는 편지봉투(96px 크레용 그림 status-invite-sent, 2026-12-09 사용자 결정 ‘점을 빼고 봉투로’).
  // 장식이라 alt는 빈 문자열, 점 셋은 없어졌다
  const letter = page.locator('img.hg-waitletter');
  await expect(letter).toBeVisible();
  await expect(letter).toHaveAttribute('alt', '');
  await expect(letter).toHaveAttribute('src', /status-invite-sent/);
  // 2026-12-10 사용자 결정으로 봉투 위 하트 스티커는 뺌(“봉투에 하트가 잘 안 어울림”, 편지 속지에는 그대로)
  await expect(page.locator('.hg-waitletter__seal')).toHaveCount(0);
  await expect(page.locator('.hg-waitdots')).toHaveCount(0);
  // 제목 바로 아래 조용한 코드 한 줄 + 보내기 + ‘설정 보기’. 6칸 코드 상자도 보조 문구도 없다
  // (2026-12-09 사용자 결정 ‘초대 코드는 한 줄로’ + “보조 문구 자리에 코드 줄을”)
  await expect(page.getByText('초대 코드를 보내 주세요')).toHaveCount(0);
  await expect(page.getByText('파트너가 들어오면 바로 시작해요')).toHaveCount(0);
  await expect(page.locator('.hg-invite-code')).toHaveCount(0);
  const codeLine = page.locator('.hg-invite-codeline');
  await expect(codeLine).toContainText(/초대 코드 [A-HJ-NP-Z2-9]{6}/);
  await expect(codeLine.getByRole('button', { name: /초대 코드 .*누르면 복사/ })).toBeVisible();
  await expect(page.getByRole('button', { name: '링크 복사' })).toBeEnabled();
  // 2026-12-31 확정 시안: ‘추천!!’ 꼬리표와 aria-describedby, 공유 안내 문단은 없다
  const kakao = page.getByRole('button', { name: '카톡으로 보내기', exact: true });
  await expect(kakao).toBeEnabled();
  await expect(kakao.locator('.hg-auth__recent')).toHaveCount(0);
  await expect(kakao).not.toHaveAttribute('aria-describedby', /.*/);
  await expect(page.getByText('추천!!')).toHaveCount(0);
  await expect(page.getByText(/숨긴 항목을 제외하고 공유해요/)).toHaveCount(0);
  // 버튼 아래 가운데 회색 글자 버튼 둘(‘초대 미리보기’ | ‘설정 보기’)
  const links = page.locator('.hg-linkpair');
  await expect(links.getByRole('button')).toHaveText(['초대 미리보기', '설정 보기']);
  await expect(links.locator('.hg-linkpair__sep')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.getByRole('button', { name: '설정 보기' })).toBeVisible();
  await expect(page.getByRole('button', { name: '둘러보기' })).toHaveCount(0);
  await page.waitForTimeout(400);
  await axe(page);
  // 아직 혼자면 홈·월급·자산 어디로 가도 O-70으로 돌아온다(앱은 둘이어야 시작한다)
  for (const url of ['/', '/salary', '/assets']) {
    await page.goto(url);
    await expect(page).toHaveURL(/\/onboarding\/o-70$/);
  }
  // 상대가 합류하면 바로 홈
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
  await page.goto('/');
  await expect(page).toHaveURL(/\/$/);

  // 분석 이벤트(32 0-4)
  await expect.poll(() => ev.some((e) => e.name === 'onboarding_completed')).toBe(true);
  expect(ev.some((e) => e.name === 'manage_answers_saved')).toBe(false);
  expect(ev.find((e) => e.name === 'push_permission_answered')?.props).toEqual({
    screen_id: 'O-55',
    result: 'later',
    kinds_on: [],
  });
  // 공통 속성 salary_mode는 보내지 않음(2026-11-30 ADR 0011, 32)
  expect(ev.find((e) => e.name === 'onboarding_completed')?.props).not.toHaveProperty(
    'salary_mode',
  );
  expect(ev.find((e) => e.name === 'onboarding_completed')?.props).toMatchObject({
    income_band: '300-1000만',
    no_income: false,
  });
  // 2026-12-10: 날짜 한 번만(O-12 건너뜀) + O-60 준비 끝 없앰 → O-03·O-11·O-12b·O-31·O-32·O-55 여섯 화면
  expect(ev.filter((e) => e.name === 'onboarding_step_viewed').length).toBeGreaterThanOrEqual(6);
  // 끝난 뒤 뒤로(웹뷰 기록)로 온보딩 화면에 오면 홈으로
  await page.goto('/onboarding/o-32');
  await expect(page).not.toHaveURL(/onboarding/);
});

// 2026-12-08 사용자 제보 “로그인하면 홈이 살짝 보였다가 ‘파트너를 기다리고 있어요’로 넘어감”:
// 어디로 보낼지는 공간을 받아야 정해진다. 받기 전에 홈 틀(회색 바탕 + 워드마크 머리)을 그렸다가 넘기면 안 된다
test('합류 전 로그인: 공간을 받기 전에 홈 틀을 그리지 않고 바로 합류 대기로', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  Object.assign(db.me, {
    nickname: '찬우',
    space_id: 'space-1',
    onboarding_done_at: NOW.toISOString(),
    onboarding_step: 'O-55',
    monthly_income: 3_500_000,
    payday: 25,
  });
  db.space = {
    id: 'space-1',
    couple_state: 'not_joined',
    marriage_status: 'married',
    version: 1,
  } as MemDb['space'];
  // 공간 응답을 붙잡아 ‘아직 어디로 갈지 모르는 동안’을 만든다(시점에 기대지 않게 직접 풀어 준다)
  let release = () => {};
  const held = new Promise<void>((r) => {
    release = r;
  });
  await page.route('**/rest/v1/couple_space*', async (route) => {
    await held;
    await route.fallback();
  });
  // 계정(app_user)도 늦춰 ‘아직 아무것도 모르는 동안’을 길게 만든다
  await page.route('**/rest/v1/app_user*', async (route) => {
    await new Promise((r) => setTimeout(r, 900));
    await route.fallback();
  });
  await page.goto('/', { waitUntil: 'commit' });
  // 화면이 자리를 잡을 때까지(라우트 묶음 불러오기 포함) 넉넉히 기다린 뒤 본다
  await page.waitForTimeout(2000);
  // 기다리는 동안 홈 틀이 보이면 안 됨(예전에는 여기서 회색 홈 바탕 + 워드마크가 1초쯤 보였음)
  await expect(page.locator('.hg-frame--alt')).toHaveCount(0);
  await expect(page.locator('.hg-mhead__logo')).toHaveCount(0);
  release();
  await heading(page, '파트너를 기다리고 있어요');
});

// 2026-12-11 사용자 질문 “A가 B를 초대 후 기다림 → B 연결 완료 하면 A가 자동으로 홈으로 전환되게 되는거야? 어떻게??”:
// O-70은 앱 틀 밖이라 틀의 알림 Realtime이 닿지 않아 예전에는 앱을 다시 켜야 바뀌었다. 이제 이 화면이
// 직접 내 알림을 구독해 ‘합류했어요’가 오면 공간을 다시 읽고 그 자리에서 홈으로 넘어간다.
test('O-70에서 상대가 합류하면 ‘연결됐어요’ + 버튼을 눌러야 홈으로(자동 전환 아님)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const rt = await mockRealtime(page);
  const db = await mockOnboarding(page, { now: NOW });
  Object.assign(db.me, {
    nickname: '찬우',
    space_id: 'space-1',
    onboarding_done_at: NOW.toISOString(),
    onboarding_step: 'O-55',
    monthly_income: 3_500_000,
    payday: 25,
  });
  db.space = {
    id: 'space-1',
    couple_state: 'not_joined',
    marriage_status: 'married',
    version: 1,
  } as MemDb['space'];
  // 지나간 제목을 모아 둔다(흐름을 통째로 보기 위해)
  await page.addInitScript(() => {
    const w = window as unknown as { __seen: string[] };
    w.__seen = [];
    const check = () => {
      const h = document.querySelector('h1, h2, [role="heading"]');
      const t = (h?.textContent || '').trim();
      if (t && w.__seen[w.__seen.length - 1] !== t) w.__seen.push(t);
    };
    const start = () => {
      check();
      new MutationObserver(check).observe(document.documentElement, {
        subtree: true,
        childList: true,
        characterData: true,
      });
    };
    if (document.documentElement) start();
    else document.addEventListener('DOMContentLoaded', start);
  });
  await page.goto('/');
  await heading(page, '파트너를 기다리고 있어요');
  // 알림 구독이 붙을 때까지
  await expect.poll(() => rt.subscribed('notification')).toBeGreaterThan(0);
  // 예빈이 합류 → 서버가 찬우에게 ‘합류했어요’ 알림을 넣는다
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
  db.partner = { id: 'yebin', nickname: '예빈' };
  rt.emit('notification', 'INSERT', {
    id: 'n-joined',
    user_id: db.me.id,
    space_id: 'space-1',
    kind: 'partner_joined',
    title: '예빈님이 합류했어요',
    body: null,
    target: '/',
    created_at: NOW.toISOString(),
    read_at: null,
  });
  // 2026-12-11 사용자 결정: 바로 홈으로 던지지 않고 ‘연결됐어요’를 보여 주되,
  // **스스로 넘어가지 않고 버튼을 눌러야** 홈으로 간다(기다리던 사람이 화면을 안 보고 있을 수 있어서).
  // 이 축하는 초대한 사람만 본다(합류한 사람 쪽 P-10은 없앰)
  await heading(page, '예빈님과 연결됐어요!');
  await expect(page.locator('.hg-joined .hg-avatar')).toHaveCount(2);
  await page.waitForTimeout(2500);
  await expect(page).toHaveURL(/\/onboarding\/o-70$/); // 저절로 넘어가지 않음
  await page.getByRole('button', { name: '홈으로 가기' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('region', { name: '한눈에 보기' })).toBeVisible();
});

// 2026-12-31 확정 시안 ‘초대 미리보기’: 파트너가 받을 초대(P-01)를 내 이름으로 그대로 보는 보기 전용 자리
test('O-70 초대 미리보기: 받은 초대와 같은 카드(보기 전용), 닫기·기기 뒤로는 대기로, 보는 중 합류하면 연결됐어요', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const rt = await mockRealtime(page);
  const db = await mockOnboarding(page, { now: NOW });
  await fakeBridge(page, { signedIn: true });
  Object.assign(db.me, {
    nickname: '찬우',
    space_id: 'space-1',
    onboarding_done_at: NOW.toISOString(),
    onboarding_step: 'O-55',
    monthly_income: 3_500_000,
    payday: 25,
  });
  db.space = {
    id: 'space-1',
    couple_state: 'not_joined',
    marriage_status: 'married',
    version: 1,
  } as MemDb['space'];
  const ev = events(page);
  await page.goto('/');
  await heading(page, '파트너를 기다리고 있어요');
  await expect(page.locator('.hg-invite-codeline')).toContainText(/초대 코드 [A-HJ-NP-Z2-9]{6}/);
  const before = { ev: ev.length, rpc: db.rpc.length };

  const open = async () => {
    await page.getByRole('button', { name: '초대 미리보기' }).click();
    await heading(page, '찬우님이 초대했어요');
  };
  await open();
  // 맨 위 작은 회색 이름표 → 봉투 → 제목 → 인용문 → ‘미리보기 닫기’ 하나뿐
  await expect(page.locator('.hg-invite-eyebrow')).toHaveText('파트너에게 보이는 초대');
  await expect(page.locator('img.hg-waitletter')).toBeVisible();
  await expect(page.locator('.hg-invite-quote')).toHaveText('“우리 이제 미래를 좀 도모해 볼까 해…”');
  await expect(page.getByRole('button', { name: '좋아, 함께 해보자' })).toHaveCount(0);
  await expect(page.getByText(/계정으로 합류해요/)).toHaveCount(0);
  await expect(page.getByText(/숨긴 항목을 제외하고 공유해요/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '링크 복사' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '미리보기 닫기' })).toBeVisible();
  await expect(page).toHaveURL(/\/onboarding\/o-70$/);
  await axe(page);
  // 닫기 → 대기
  await page.getByRole('button', { name: '미리보기 닫기' }).click();
  await heading(page, '파트너를 기다리고 있어요');
  // 기기 뒤로(Android) → 대기(앱을 떠나지 않음)
  await open();
  expect(await pressHardwareBack(page)).toBe(true);
  await heading(page, '파트너를 기다리고 있어요');
  await expect(page).toHaveURL(/\/onboarding\/o-70$/);
  // 순수 보기: 수락·보내기·코드 사용·로그인·분석 이벤트 없음
  const f = await fb(page);
  expect(f.shared).toHaveLength(0);
  expect(f.started).toHaveLength(0);
  expect(db.rpc.slice(before.rpc)).not.toEqual(
    expect.arrayContaining([expect.stringMatching(/join|invite_preview|reserve/)]),
  );
  expect(ev.slice(before.ev)).toEqual([]);

  // 보는 중에 상대가 합류하면 기존 완료 처리(‘연결됐어요’)가 이긴다
  await open();
  await expect.poll(() => rt.subscribed('notification')).toBeGreaterThan(0);
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
  db.partner = { id: 'yebin', nickname: '예빈' };
  rt.emit('notification', 'INSERT', {
    id: 'n-joined',
    user_id: db.me.id,
    space_id: 'space-1',
    kind: 'partner_joined',
    title: '예빈님이 합류했어요',
    body: null,
    target: '/',
    created_at: NOW.toISOString(),
    read_at: null,
  });
  await heading(page, '예빈님과 연결됐어요!');
  await expect(page.getByRole('button', { name: '미리보기 닫기' })).toHaveCount(0);
  await page.getByRole('button', { name: '홈으로 가기' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('O-32 ‘날짜가 정해져 있지 않아요’(매달 달라요일 때만): 날짜 없음 문구, 확인 목록 없음', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  await start(page, '연애 중이에요');
  await page.getByRole('checkbox', { name: '매달 금액이 달라요' }).click();
  await expect(page.getByText('평소에 받는 금액을 입력해 주세요.')).toBeVisible();
  await expect(page.getByText('수입이 없으면 0원을 입력해 주세요.')).toHaveCount(0);
  await amount(page).fill('2800000');
  await next(page);
  await heading(page, '매달 며칠에 수입이 들어오나요?');
  await page.getByRole('checkbox', { name: '날짜가 정해져 있지 않아요' }).click();
  await axe(page);
  await next(page);
  await heading(page, '파트너 소식과 금융 일정을 알려 드릴까요?');
  await expect(page.getByText('경조사 일주일 전에도 알려 드려요')).toHaveCount(0);
  await page.getByRole('button', { name: '나중에 할게요' }).click();
  // 2026-12-10: O-55에서 바로 합류 대기(O-70)
  await expect(page).toHaveURL(/\/onboarding\/o-70$/);
  expect(db.me).toMatchObject({ payday: null, payday_last: false, payday_none: true });
  expect(db.space?.marriage_status).toBe('dating');
  // 2026-12-07 ADR 0013: 온보딩은 템플릿도 확인 목록도 만들지 않는다
  expect(db.splits).toHaveLength(0);
  expect(db.checklists).toHaveLength(0);
});

test('O-55 알림 받기(앱): OS 허용 창 → 기기 등록 → A-06 “앱 잠금을 켤까요?” 건너뛰기 → 합류 대기(O-70)', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  await fakeBridge(page, { signedIn: true, pin: null, push: { status: 'prompt', grant: true } });
  const ev = events(page);
  await start(page);
  await salary(page);
  await page.getByRole('button', { name: '알림 받기' }).click();
  // 앱 잠금 권장(건너뛸 수 있음, 2026-11-13). 가입 직후가 아니라 2026-12-10부터 O-55 바로 뒤
  await heading(page, '앱 잠금을 켤까요?');
  expect((await fb(page)).pushRequests).toBe(1);
  await expect.poll(() => db.rpc.includes('register_push_device')).toBe(true);
  expect(ev.find((e) => e.name === 'push_permission_answered')?.props).toMatchObject({
    screen_id: 'O-55',
    result: 'granted',
  });
  await expect(page.getByText('기기 잠금이 있어도 한 번 더 지켜 줘요')).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: '나중에 할게요' }).click();
  // 아직 혼자라 홈이 아니라 합류 대기(O-70)
  await expect(page).toHaveURL(/\/onboarding\/o-70$/);
  expect(db.me.onboarding_done_at).toBeTruthy();
  expect((await fb(page)).pin).toBeNull();
  expect(ev.find((e) => e.name === 'app_lock_answered')?.props).toEqual({ result: 'later' });
});

test('A-06 ‘켜기’면 PIN 정하기 흐름, 다 정하면 합류 대기(O-70)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  Object.assign(db.me, {
    nickname: '찬우',
    onboarding_step: 'O-55',
    monthly_income: 3_500_000,
    payday: 25,
  });
  await mockSpace(db);
  await fakeBridge(page, { signedIn: true, pin: null });
  const ev = events(page);
  await page.goto('/onboarding/o-55'); // 마지막 화면(2026-12-10 O-60 없앰)
  await page.getByRole('button', { name: '나중에 할게요' }).click();
  await heading(page, '앱 잠금을 켤까요?');
  await page.getByRole('button', { name: '켜기' }).click();
  await heading(page, /PIN 6자리를 정해 주세요/);
  await page.keyboard.type('258036');
  await heading(page, /한 번 더/);
  await page.keyboard.type('258036');
  // 아직 혼자라 홈이 아니라 합류 대기(O-70, 2026-12-07 ADR 0013)
  await expect(page).toHaveURL(/\/onboarding\/o-70$/);
  expect((await fb(page)).pin).toBe('258036');
  expect(ev.find((e) => e.name === 'app_lock_answered')?.props).toEqual({ result: 'on' });
});

/** 공간을 미리 만들어 둠(이어하기 테스트) */
async function mockSpace(db: MemDb) {
  db.space = {
    id: 'space-1',
    couple_state: 'not_joined',
    marriage_status: 'married',
    version: 1,
  };
  db.me.space_id = 'space-1';
}

test('O-31 공개 고지 한 줄·‘바꾸기’·공개 시트 없음(2026-12-01)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await mockOnboarding(page, { now: NOW });
  await start(page);
  await expect(page.getByRole('heading', { name: '한 달 실수령액은 얼마예요?' })).toBeVisible();
  await expect(page.getByText('월 수입은 파트너와 같이 봐요')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '바꾸기' })).toHaveCount(0);
  await axe(page);
});

test('이어하기: 가장 멀리 간 화면으로, 뺀 화면(O-06·O-07·O-13·O-10·O-30계)은 옮김', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  await start(page, '연애 중이에요');
  await expect.poll(() => db.me.onboarding_step).toBe('O-31');
  await back(page);
  await heading(page, '연애를 시작한 날은 언제예요?');
  await page.waitForTimeout(300);
  expect(db.me.onboarding_step).toBe('O-31');
  await page.goto('/');
  await heading(page, '한 달 실수령액은 얼마예요?');
  for (const [old, now] of [
    ['O-06', 'o-11'],
    ['O-07', 'o-11'],
    ['O-13', 'o-31'],
    ['O-10', 'o-03'],
    // 2026-11-30 없앤 O-30계(ADR 0011)
    ['O-30', 'o-31'],
    ['O-30B', 'o-31'],
    ['O-30C', 'o-31'],
  ] as const) {
    db.me.onboarding_step = old;
    await page.goto('/');
    await expect(page).toHaveURL(new RegExp(`/onboarding/${now}$`));
  }
  // 홈 띠 waiting_joiner(/onboarding/resume) → 가장 멀리 간 화면
  db.me.onboarding_step = 'O-31';
  await page.goto('/onboarding/resume');
  await expect(page).toHaveURL(/\/onboarding\/o-31$/);
});

// 월급이 없으면 0원을 입력한다(2026-12-08 사용자 결정: ‘지금은 월급이 없어요’ 글자 버튼과 확인 대화상자는 없앰)
test('월 수입 0원: 확인 대화상자 없이 O-32 없이 O-55, 뒤로 와서 월 수입을 넣어도 템플릿은 없음', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  await start(page, '결혼 준비 중이에요');
  await expect(page.getByRole('button', { name: '지금은 월 수입이 없어요' })).toHaveCount(0);
  await amount(page).fill('0');
  // 2026-12-31: 0원이면 둘째 줄이 바뀌고, 입력한 0은 숫자 그대로(오류 없음)
  await expect(page.getByText('0원으로 입력하면 수입일은 묻지 않아요.')).toBeVisible();
  await expect(amount(page)).toHaveValue('0');
  await expect(page.getByText('0원보다 큰 금액을 넣어 주세요')).toHaveCount(0);
  await axe(page);
  await next(page); // 0원은 이상값 확인(10만 원 미만)도 하지 않고 바로 넘어간다
  await heading(page, '파트너 소식과 금융 일정을 알려 드릴까요?');
  // 2026-12-07 ADR 0013: 온보딩은 템플릿을 만들지 않는다
  expect(db.splits).toHaveLength(0);
  // 아직 마치기 전이라 뒤로 갈 수 있다(O-55 → O-31, O-32는 건너뜀)
  await back(page);
  await heading(page, '한 달 실수령액은 얼마예요?');
  await expect(amount(page)).toHaveValue('');
  await amount(page).fill('3500000');
  await next(page);
  await heading(page, '매달 며칠에 수입이 들어오나요?');
  await next(page);
  await heading(page, '10월 23일 아침에 수입일을 알려 드릴까요?');
  // 뒤로 와서 월급을 넣어도 템플릿은 만들지 않는다(둘이 합류한 뒤 같이 만든다, ADR 0013)
  expect(db.splits).toHaveLength(0);
  expect(db.me.monthly_income).toBe(3_500_000);
  // 2026-12-10: 마지막 화면에서 마치면 준비 끝 없이 바로 합류 대기(O-70)
  await page.getByRole('button', { name: '나중에 할게요' }).click();
  await expect(page).toHaveURL(/\/onboarding\/o-70$/);
});

// 2026-12-07 ADR 0013: 온보딩이 템플릿을 만들지 않으므로 ‘월급을 바꾸면 다시 만듦’도 없다(월급만 바뀐다)
test('마지막 화면에서 뒤로 → 월 수입을 바꿔도 템플릿은 만들지 않음(S2-01)', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  await start(page);
  await salary(page);
  expect(db.splits).toHaveLength(0);
  // O-55 → O-32 → O-31. 화면이 바뀐 걸 보고 다음 뒤로를 누른다(연속 클릭하면 앞 화면의 뒤로를 또 눌러 건너뜀)
  for (const h of ['매달 며칠에 수입이 들어오나요?', '한 달 실수령액은 얼마예요?']) {
    await back(page);
    await heading(page, h);
  }
  await amount(page).fill('4000000');
  await next(page);
  await heading(page, '매달 며칠에 수입이 들어오나요?');
  await next(page);
  await heading(page, '10월 23일 아침에 수입일을 알려 드릴까요?');
  expect(db.splits).toHaveLength(0);
  expect(db.me.monthly_income).toBe(4_000_000);
});

// 2026-12-07 ADR 0013: 온보딩 중에 상대가 먼저 합류하면 마지막 화면 다음이 합류 대기가 아니라 바로 홈
test('파트너가 온보딩 중에 먼저 합류: 관리 형태 질문 없이, 템플릿 없이, 마치면 바로 홈', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  await start(page);
  Object.assign(db.space ?? {}, { couple_state: 'connected' });
  db.partner = {
    id: 'yebin',
    nickname: '예빈',
    monthly_income: 2_700_000,
    payday: 10,
    payday_last: false,
  };
  await salary(page);
  // 온보딩은 템플릿을 만들지 않는다(둘이 합류한 뒤 같이 만든다)
  expect(db.splits).toHaveLength(0);
  await page.getByRole('button', { name: '나중에 할게요' }).click(); // O-55 알림에서 마침
  // 이미 연결됐으니 합류 대기(O-70) 없이 바로 홈
  await expect(page).toHaveURL(/\/$/);
});

test('O-31 금액: 999억 넘으면 다음 비활성(S2-06), 100,000원 미만·100,000,000원 초과는 한 번 확인(S2-07), 소수점은 버림(S2-18)', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  await start(page);
  const btn = page.getByRole('button', { name: '다음' });
  await amount(page).fill('100000000000');
  await expect(page.getByText('999억 원까지 넣을 수 있어요')).toBeVisible();
  await expect(btn).toBeDisabled();
  await amount(page).fill('1234567890123');
  await expect(amount(page)).toHaveValue('100,000,000,000');
  await amount(page).fill('3500000.5');
  await expect(amount(page)).toHaveValue('3,500,000');
  await amount(page).fill('50000');
  await next(page);
  await expect(
    page.getByRole('alert').filter({ hasText: '한 달에 50,000원이 맞나요?' }),
  ).toBeVisible();
  await axe(page);
  await amount(page).fill('150000000');
  await next(page);
  await expect(page.getByText('한 달에 150,000,000원이 맞나요?')).toBeVisible();
  await next(page);
  await heading(page, '매달 며칠에 수입이 들어오나요?');
  expect(db.me.monthly_income).toBe(150_000_000);
});

test('Enter 키 = 주 버튼(S2-08): 선택 화면은 숫자 키, 휠·O-55도 Enter', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await mockOnboarding(page, { now: NOW });
  await page.goto('/');
  await heading(page, '내 이름이나 애칭을 알려 주세요');
  await page.keyboard.type('찬우');
  await page.keyboard.press('Enter');
  await heading(page, '두 사람은 어떤 사이예요?');
  await page.keyboard.press('3');
  await skipDate(page, '연애 중이에요');
  await heading(page, '한 달 실수령액은 얼마예요?');
  await page.keyboard.type('3500000');
  await page.keyboard.press('Enter');
  await heading(page, '매달 며칠에 수입이 들어오나요?');
  await page.keyboard.press('Enter');
  await heading(page, '10월 23일 아침에 수입일을 알려 드릴까요?');
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('Enter'); // O-55 ‘알림 받기’로 마침
  // 2026-12-10: 준비 끝 없이 바로 합류 대기(O-70)
  await expect(page).toHaveURL(/\/onboarding\/o-70$/);
});

test('이름: 보이는 글자로 셈(커플 이모지 = 1자, S2-19), 공백만이면 오류', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  await page.goto('/');
  const f = page.getByLabel('내 이름이나 애칭을 알려 주세요');
  await f.fill('   ');
  await expect(page.getByText('이름을 넣어 주세요')).toBeVisible();
  await expect(page.getByRole('button', { name: '다음' })).toBeDisabled();
  const couple = '👩‍❤️‍👨';
  await f.fill(`${couple.repeat(6)}찬우`);
  await expect(page.getByText('8/10')).toBeVisible();
  await next(page);
  await heading(page, '두 사람은 어떤 사이예요?');
  expect(db.me.nickname).toBe(`${couple.repeat(6)}찬우`);
});



test('O-32 월 수입날 고르기(A안): 칩 + 직접 입력하기는 서로 하나만, 범위 오류, 31일 안내, 날짜 없음은 끔(2026-11-25)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  Object.assign(db.me, {
    nickname: '찬우',
    onboarding_step: 'O-32',
    monthly_income: 3_500_000,
    income_variable: true,
  });
  await page.goto('/onboarding/o-32');
  await heading(page, '매달 며칠에 수입이 들어오나요?');
  await expect(page.getByText('회사마다 많이 쓰는 날을 먼저 보여 드려요')).toHaveCount(0);
  // 휠도 1~31 판도 아님: 칩 6개(10 15 20 21 25 말일) + 직접 입력하기 칸
  await expect(page.locator('.hg-wheel')).toHaveCount(0);
  const chips = page.getByRole('radiogroup', { name: '매달 며칠에 수입이 들어오나요?' });
  await expect(chips.getByRole('radio')).toHaveCount(6);
  await expect(chips.getByRole('radio').allTextContents()).resolves.toEqual([
    '10일',
    '15일',
    '20일',
    '21일',
    '25일',
    '말일',
  ]);
  const custom = page.getByRole('textbox', { name: '다른 날 직접 입력하기' });
  const d25 = chips.getByRole('radio', { name: '25일' });
  await expect(d25).toBeChecked();
  await expect(custom).toHaveValue('');
  // 고른 칩은 흰 칸 + 700 + 오렌지 글자, 누르는 칸 44px 이상
  const box = await d25.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
  expect(await d25.evaluate((el) => getComputedStyle(el).fontWeight)).toBe('700');
  const css = await page.evaluate(() => {
    const read = (v: string, prop: 'color' | 'backgroundColor') => {
      const s = document.createElement('i');
      s.style[prop] = `var(${v})`;
      document.body.append(s);
      const c = getComputedStyle(s)[prop];
      s.remove();
      return c;
    };
    return { text: read('--accent-app-text', 'color'), on: read('--choice-on', 'backgroundColor') };
  });
  // 고르는 순간 색이 바뀌는 중일 수 있어 전환이 끝나길 기다림
  await expect.poll(() => d25.evaluate((el) => getComputedStyle(el).color)).toBe(css.text);
  await expect.poll(() => d25.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(css.on);
  await expect(page.getByText('그날이 없는 달은 말일로 계산해요')).toHaveCount(0);
  // 직접 입력하기: 31 → 칩 해제 + 안내
  await custom.fill('31');
  await expect(chips.getByRole('radio', { name: '25일' })).not.toBeChecked();
  await expect(page.getByText('그날이 없는 달은 말일로 계산해요')).toBeVisible();
  await expect(page.getByRole('button', { name: '다음' })).toBeEnabled();
  // 칩을 고르면 직접 입력하기가 비워짐
  await chips.getByRole('radio', { name: '말일' }).click();
  await expect(chips.getByRole('radio', { name: '말일' })).toBeChecked();
  await expect(custom).toHaveValue('');
  await expect(page.getByText('그날이 없는 달은 말일로 계산해요')).toHaveCount(0);
  // 범위 밖: 오류 + 칩 해제 + 다음 꺼짐
  await custom.fill('32');
  await expect(
    page.getByRole('alert').filter({ hasText: '1~31 사이로 입력해 주세요' }),
  ).toBeVisible();
  await expect(chips.getByRole('radio', { name: '말일' })).not.toBeChecked();
  await expect(page.getByRole('button', { name: '다음' })).toBeDisabled();
  await custom.fill('0');
  await expect(page.getByText('1~31 사이로 입력해 주세요')).toBeVisible();
  await custom.fill('');
  await expect(page.getByText('1~31 사이로 입력해 주세요')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '다음' })).toBeDisabled();
  await custom.fill('7');
  await expect(page.getByRole('button', { name: '다음' })).toBeEnabled();
  // 키보드: 칩에서 →
  await chips.getByRole('radio', { name: '10일' }).click();
  await chips.getByRole('radio', { name: '10일' }).press('ArrowRight');
  await expect(chips.getByRole('radio', { name: '15일' })).toBeChecked();
  // ‘날짜가 정해져 있지 않아요’(매달 금액이 달라요일 때만) = 고르기를 흐리게 끔
  await page.getByRole('checkbox', { name: '날짜가 정해져 있지 않아요' }).click();
  await expect(page.locator('.hg-payday')).toHaveAttribute('aria-disabled', 'true');
  // 꺼진 동안은 고른 표시가 없음(모든 칩이 같은 꺼진 회색, 2026-11-25)
  await expect(page.locator('.hg-payday__chip.is-on')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '다음' })).toBeEnabled();
  await axe(page);
  await page.getByRole('checkbox', { name: '날짜가 정해져 있지 않아요' }).click();
  await expect(page.locator('.hg-payday')).not.toHaveAttribute('aria-disabled', 'true');
  // 풀면 이전 선택(15일)이 돌아옴
  await expect(chips.getByRole('radio', { name: '15일' })).toBeChecked();
  // 오류 칸은 선 하나: 포커스여도 ink 링(outline)을 겹치지 않고 빨간 2px 선이 포커스를 겸함
  await custom.fill('40');
  await custom.focus();
  const errBox = page.locator('.hg-payday__custom.is-error');
  await expect(errBox).toHaveCount(1);
  const st = await errBox.evaluate((el) => {
    const c = getComputedStyle(el);
    return { outline: c.outlineStyle, shadow: c.boxShadow };
  });
  expect(st.outline).toBe('none');
  expect(st.shadow).toContain('2px');
});

test('O-32 직접 입력한 날이 저장되고 다시 열면 칩 날짜는 칩으로, 아닌 날은 직접 입력하기 칸에 복원됨', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  Object.assign(db.me, {
    nickname: '찬우',
    onboarding_step: 'O-32',
    monthly_income: 3_500_000,
    payday: 17,
    payday_last: false,
  });
  await page.goto('/onboarding/o-32');
  await heading(page, '매달 며칠에 수입이 들어오나요?');
  const chips = page.getByRole('radiogroup', { name: '매달 며칠에 수입이 들어오나요?' });
  const custom = page.getByRole('textbox', { name: '다른 날 직접 입력하기' });
  await expect(custom).toHaveValue('17');
  await expect(chips.getByRole('radio', { checked: true })).toHaveCount(0);
  await custom.fill('3');
  await page.getByRole('button', { name: '다음' }).click();
  await expect.poll(() => db.me.payday).toBe(3);
  expect(db.me.payday_last).toBe(false);
  // O-55: 10/3은 지났으니 11월 3일(화), 앞당기지 않아 도움말 없음(2026-12-31)
  await heading(page, '11월 3일 아침에 수입일을 알려 드릴까요?');
  await expect(page.getByText(/앞당겨 알려 드려요/)).toHaveCount(0);
});

test('O-32 저장된 월 수입날이 칩 날짜면 그 칩, 말일이면 말일 칩이 골라진 채로 열림', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  Object.assign(db.me, {
    nickname: '찬우',
    onboarding_step: 'O-32',
    monthly_income: 3_500_000,
    payday: 15,
    payday_last: false,
  });
  await page.goto('/onboarding/o-32');
  await heading(page, '매달 며칠에 수입이 들어오나요?');
  const chips = page.getByRole('radiogroup', { name: '매달 며칠에 수입이 들어오나요?' });
  await expect(chips.getByRole('radio', { name: '15일' })).toBeChecked();
  await expect(page.getByRole('textbox', { name: '다른 날 직접 입력하기' })).toHaveValue('');
});



// 구역 6 온보딩·합류 화면 검토(2026-11-25) 수정 9가지
test('O-31 오프라인에서 ‘다음’: Toast “인터넷에 연결되면 할 수 있어요”, 주 버튼을 가리지 않고 그 위, 입력값 그대로', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  await start(page);
  await amount(page).fill('3500000');
  // 끊김 신호(offline 이벤트) 없이 쓰기가 네트워크 오류로 실패하는 경우도 같은 안내
  await page.route(/\/rest\/v1\/|\/auth\/v1\/health/, (r) => r.abort('internetdisconnected'));
  await next(page);
  const toast = page.locator('.hg-toast');
  await expect(toast).toContainText('인터넷에 연결되면 할 수 있어요');
  await expect(toast).not.toContainText('잠시 문제가 생겼어요');
  await toast.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  // 공개 고지 줄은 2026-12-01 없앰: 토스트는 주 버튼을 가리지 않고 그 위
  const btn = await page.getByRole('button', { name: '다음', exact: true }).boundingBox();
  const tb = await toast.boundingBox();
  expect((tb?.y ?? 0) + (tb?.height ?? 0)).toBeLessThanOrEqual(btn?.y ?? 0);
  await expect(amount(page)).toHaveValue('3,500,000');
  await expect(page).toHaveURL(/\/onboarding\/o-31$/);
  expect(db.me.monthly_income ?? null).not.toBe(3_500_000);
});

test('O-31 월 수입 읽기 줄 자리를 미리 잡음(칩이 안 밀림)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  await mockOnboarding(page, { now: NOW });
  await start(page);
  const chip = page.locator('.hg-quick .hg-chip').first();
  // 들어오는 움직임(6px)이 끝난 뒤 잼
  const settled = () =>
    page.evaluate(() =>
      Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))),
    );
  await settled();
  const before = (await chip.boundingBox())?.y ?? 0;
  await amount(page).fill('3500000');
  await expect(page.getByText('350만 원', { exact: true })).toBeVisible();
  await settled();
  expect((await chip.boundingBox())?.y ?? -1).toBe(before);
});

test('질문 선택지 카드(O-11 등, 2026-12-10 테두리형): 흰 카드 + 테두리, 고르면 오렌지 테두리·옅은 오렌지 판 + 체크 원, 고르면 바로 넘어감', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  await mockOnboarding(page, { now: NOW });
  await page.goto('/');
  await page.getByLabel('내 이름이나 애칭을 알려 주세요').fill('찬우');
  await next(page);
  await heading(page, '두 사람은 어떤 사이예요?');
  const cards = page.locator('.hg-option--card');
  await expect(cards).toHaveCount(3);
  await expect(page.locator('.hg-option__mark')).toHaveCount(3);
  const first = cards.first();
  const box = await first.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(56);
  // 2026-12-10 사용자 결정 ‘테두리형’: 안 고른 카드는 바탕 색(surface) + 1px hairline 테두리(라이트·다크 같은 규칙)
  const token = (name: string) =>
    page.evaluate(
      (n) => {
        const el = document.createElement('span');
        el.style.color = `var(${n})`;
        document.body.append(el);
        const v = getComputedStyle(el).color;
        el.remove();
        return v;
      },
      name,
    );
  expect(
    await first.evaluate((el) => {
      const c = getComputedStyle(el);
      return { width: c.borderTopWidth, border: c.borderTopColor, bg: c.backgroundColor };
    }),
  ).toEqual({ width: '1px', border: await token('--hairline'), bg: await token('--surface') });
  expect(await first.evaluate((el) => getComputedStyle(el).borderRadius)).toBe('16px');
  const mark = first.locator('.hg-option__mark');
  const empty = await mark.evaluate((el) => getComputedStyle(el).backgroundColor);
  await radio(page, '결혼했어요');
  await skipDate(page);
  await heading(page, '한 달 실수령액은 얼마예요?');
  // 뒤로 와서 보면 고른 카드: 오렌지 체크 원 + 700
  await back(page);
  await heading(page, '결혼한 날은 언제예요?');
  await back(page);
  await heading(page, '두 사람은 어떤 사이예요?');
  const on = page.getByRole('radio', { name: '결혼했어요' });
  await expect(on).toBeChecked();
  const filled = await on
    .locator('.hg-option__mark')
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(filled).not.toBe(empty);
  // 고른 카드는 오렌지 테두리(보이는 2px: 1px 테두리 + 같은 색 inset 1px) + 옅은 오렌지 판
  expect(
    await on.evaluate((el) => {
      const c = getComputedStyle(el);
      return {
        border: c.borderTopColor,
        bg: c.backgroundColor,
        inset: c.boxShadow.includes('inset'),
      };
    }),
  ).toEqual({
    border: await token('--accent-app'),
    bg: await token('--accent-app-soft'),
    inset: true,
  });
  expect(await on.evaluate((el) => getComputedStyle(el).fontWeight)).toBe('400');
  expect(
    await on.locator('.hg-option__label').evaluate((el) => getComputedStyle(el).fontWeight),
  ).toBe('700');
  await axe(page);
});

test('A-06 앱 잠금 묻기: ‘나중에 할게요’는 주 버튼 왼쪽 글자 버튼(회색 상자 버튼 아님)', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(NOW);
  await mockOnboarding(page, { now: NOW });
  await fakeBridge(page, { signedIn: true, pin: null });
  await start(page);
  await salary(page);
  await page.getByRole('button', { name: '나중에 할게요' }).click(); // O-55에서 마침(2026-12-10 O-60 없앰)
  await heading(page, '앱 잠금을 켤까요?');
  const later = page.getByRole('button', { name: '나중에 할게요' });
  await expect(later).toHaveClass(/hg-btn--link/);
  await expect(later).toHaveClass(/hg-btn--quiet/);
  await expect(later).not.toHaveClass(/hg-btn--secondary/);
  const lb = await later.boundingBox();
  const pb = await page.getByRole('button', { name: '켜기' }).boundingBox();
  expect((lb?.x ?? 0) + (lb?.width ?? 0)).toBeLessThanOrEqual(pb?.x ?? 0);
  await axe(page);
});
