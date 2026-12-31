import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { fakeBridge } from './fake-bridge';
import { mockOnboarding, mockSupabase, SB } from './mocks';

// 파트너 합류(docs/spec/18-partner-join.md). 예빈이 찬우의 초대 링크로 합류한다.

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const heading = (page: Page, name: string | RegExp) =>
  expect(page.getByRole('heading', { name })).toBeVisible();

const mockPreview = (page: Page) =>
  page.route(`${SB}/rest/v1/rpc/invite_preview`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ inviter_nickname: '찬우', status: 'ok' }]),
      headers: { 'Access-Control-Allow-Origin': '*' },
    }),
  );

test('로그인 전: 초대한 사람을 보여 주고, 수락 → 로그인 뒤 돌아올 자리 기억', async ({
  page,
}) => {
  await mockSupabase(page);
  await mockPreview(page);
  await page.goto('/i/K7M2QX');
  await heading(page, '찬우님이 초대했어요');
  await expect(page.getByText('“우리 이제 미래를 좀 도모해 볼까 해…”')).toBeVisible();
  await expect(page.getByText(/숨긴 항목을 제외하고 공유해요/)).toHaveCount(0);
  await axe(page);
  await page.getByRole('button', { name: '좋아, 함께 해보자' }).click();
  await heading(page, '찬우님 공간에 합류할 계정을 골라요');
  // 초대 경로는 2026-12-30 시안에서도 그대로: 도움말 없음, 일반 A-02 제목·도움말이 섞이지 않음
  await expect(page.locator('.hg-auth__help')).toHaveCount(0);
  await expect(page.getByText('처음이라면 회원가입으로 이어져요')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '로그인할 계정을 골라 주세요' })).toHaveCount(0);
  await axe(page);
  const back = await page.evaluate(
    () => localStorage.getItem('sweetwo.return-to') ?? sessionStorage.getItem('sweetwo.return-to'),
  );
  expect(back).toBe('/i/K7M2QX?go=1');
});

test('O-01 ‘코드 입력하기’ → P-01 코드 입력 → 초대 확인 → 수락 → A-02 초대 문구', async ({
  page,
}) => {
  await mockSupabase(page);
  await mockPreview(page);
  await page.goto('/');
  await page.getByRole('button', { name: '코드 입력하기' }).click();
  await heading(page, '초대 코드를 입력해 주세요');
  await expect(page.getByText('파트너에게 받은 영문과 숫자 6자리예요')).toBeVisible();
  const next = page.getByRole('button', { name: '다음' });
  const input = page.getByLabel('초대 코드');
  await expect(next).toBeDisabled();
  await input.fill('k7m2q1'); // 1은 코드에 안 쓰는 글자
  await expect(input).toHaveValue('K7M2Q1');
  // 이유를 알려 줌(2026-11-15 3차 검토)
  await expect(
    page.getByText('초대 코드에는 0, 1, I, O가 없어요. 받은 코드를 다시 확인해 주세요'),
  ).toBeVisible();
  await expect(next).toBeDisabled();
  await axe(page);
  await input.fill('k7m2qx');
  await input.press('Enter');
  await expect(page).toHaveURL(/\/i\/K7M2QX$/);
  await heading(page, '찬우님이 초대했어요');
  await page.getByRole('button', { name: '좋아, 함께 해보자' }).click();
  await heading(page, '찬우님 공간에 합류할 계정을 골라요');
  await page.getByRole('button', { name: /^(뒤로|이전)/ }).click();
  await heading(page, '찬우님이 초대했어요');
});

// 2026-11-13 v2.2(15 O-01, 18 P-01): 첫 실행에 설치 리퍼러(Android)·클립보드(iOS)에 초대 코드가 있으면 시트로 먼저 물음.
// 브리지(window.sweetwo.inviteCode)가 코드를 주면 “받은 초대 코드로 합류할까요?” → 합류하기 한 번으로 A-02. 한 번만
test('첫 실행 초대 코드 자동 입력: 시트 → 합류하기 한 번으로 A-02, 뒤로는 P-01, 다시 열면 묻지 않음', async ({
  page,
}) => {
  await mockSupabase(page);
  await mockPreview(page);
  await fakeBridge(page, { inviteCode: { code: 'k7m2qx', source: 'clipboard' } });
  const ev: unknown[] = [];
  page.on('console', async (m) => {
    if (m.type() === 'debug' && m.text().startsWith('[analytics]'))
      ev.push(await Promise.all(m.args().map((a) => a.jsonValue())));
  });
  await page.goto('/');
  const sheet = page.getByRole('dialog', { name: '받은 초대 코드로 합류할까요?' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText('초대 코드 K 7 M 2 Q X')).toHaveCount(1);
  await axe(page);
  await sheet.getByRole('button', { name: '합류하기' }).click();
  // 시트에서 한 번 눌렀으니 P-01 수락 버튼을 다시 누르지 않고 바로 A-02 초대 문구(2026-11-13 실구동)
  await heading(page, '찬우님 공간에 합류할 계정을 골라요');
  expect(
    await page.evaluate(
      () =>
        localStorage.getItem('sweetwo.return-to') ?? sessionStorage.getItem('sweetwo.return-to'),
    ),
  ).toBe('/i/K7M2QX?go=1');
  // 뒤로 오면 P-01(다시 넘어가지 않음)
  await page.getByRole('button', { name: /^(뒤로|이전)/ }).click();
  await expect(page).toHaveURL(/\/i\/K7M2QX$/);
  await heading(page, '찬우님이 초대했어요');
  expect(ev).toContainEqual([
    '[analytics]',
    'invite_code_autofilled',
    { source: 'clipboard', result: 'join' },
  ]);
  // 이 기기에서는 한 번만
  await page.evaluate(() => localStorage.removeItem('sweetwo.started'));
  await page.goto('/start');
  await heading(page, '둘이서 만드는 달콤한 자산파이');
  await expect(sheet).toHaveCount(0);
});

test('첫 실행 초대 코드: ‘아니요, 새로 시작할게요’면 시트만 닫힘', async ({ page }) => {
  await mockSupabase(page);
  await fakeBridge(page, { inviteCode: { code: 'K7M2QX', source: 'referrer' } });
  await page.goto('/');
  const sheet = page.getByRole('dialog', { name: '받은 초대 코드로 합류할까요?' });
  await sheet.getByRole('button', { name: '아니요, 새로 시작할게요' }).click();
  await expect(sheet).toHaveCount(0);
  await heading(page, '둘이서 만드는 달콤한 자산파이');
  await expect(page.getByRole('button', { name: '시작하기' })).toBeVisible();
});

// 2026-12-11 사용자 제보 “구글 계정으로 로그인하는데 화면 전환에 번쩍임이 있다 — 스켈레톤이 생겼다가
// 번쩍이면서 없어지고 다시 생기는 등”: 흐름 화면의 뼈대가 0.3초 미뤄져 그만큼 **틀만 있고 줄이 없는**
// 빈 화면이었다가 줄이 뒤늦게 들어왔다. 가입을 막 마치고 들어오는 길은 받아 둔 것이 없어 늘 서버를
// 한 번 다녀오므로 그 지연은 깜빡임을 막는 게 아니라 깜빡임을 만든다(QuestionSkeleton instant).
// 시간에 기대지 않고 재려고, 넘어가는 동안 DOM을 지켜보다가 ‘뼈대 틀은 있는데 줄이 0개’인 순간이
// 한 번이라도 있었는지 잡는다(예전 코드에서는 그 순간이 0.3초 동안 이어진다)
test('약관 → 합류: 넘어가는 동안 줄 없는 빈 뼈대를 거치지 않음', async ({ page }) => {
  await mockSupabase(page, { loginState: { state: 'new', needs_email: false } });
  await page.addInitScript(() => {
    sessionStorage.setItem('sweetwo.pending-provider', 'google');
    localStorage.setItem('sb-session-code-verifier', JSON.stringify('e2e-verifier'));
    localStorage.setItem('sweetwo.started', '1');
    localStorage.setItem('sweetwo.pending-invite', 'K7M2QX');
  });
  // 합류를 시작하는 요청을 붙잡아 ‘아직 다음 화면을 모르는 동안’을 길게 만든다
  let release = () => {};
  const held = new Promise<void>((r) => {
    release = r;
  });
  await page.route(`${SB}/rest/v1/rpc/invite_preview`, async (route) => {
    await held;
    await route.fallback();
  });
  await page.goto('/auth/callback?code=e2e-code');
  await expect(page.getByRole('heading', { name: '약관에 동의해 주세요' })).toBeVisible();
  await page.getByRole('checkbox', { name: '모두 동의해요(선택 포함)' }).click();
  await page.evaluate(() => {
    const w = window as unknown as { __blankSkel: boolean };
    w.__blankSkel = false;
    const check = () => {
      const q = document.querySelector('.hg-skelq');
      if (q && q.querySelectorAll('.hg-skel').length === 0) w.__blankSkel = true;
    };
    check();
    new MutationObserver(check).observe(document.body, { subtree: true, childList: true });
  });
  await page.getByRole('button', { name: '동의하고 계속하기' }).click();
  await expect(page.locator('.hg-skelq .hg-skel').first()).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as { __blankSkel: boolean }).__blankSkel),
  ).toBe(false);
  release();
});

// 2026-12-11 사용자 제보 “로그인하고 다음 화면인 애칭 입력 화면 넘어갈 때 중간에 다른 화면이 하나 뜨는 것 같아”:
// 로그인·가입을 마치고 돌아오는 `?go=1`은 **지나가는 자리**인데, 이미 수락한 초대 카드를 다시 그려 놓고
// 합류 요청이 끝나기를 기다렸다(재어 보니 초대 카드가 한 번 더 번쩍였다). 그동안은 뼈대로 지나간다
test('로그인하고 돌아오는 길(?go=1): 수락한 초대 카드를 다시 보이지 않고 바로 합류 질문으로', async ({
  page,
}) => {
  const db = await mockOnboarding(page, { now: new Date('2026-10-07T10:00:00+09:00') });
  db.partner = { id: 'starter', nickname: '찬우' };
  Object.assign(db.space ?? {}, { created_by: 'starter' });
  // 합류 요청을 붙잡아 ‘지나가는 자리’가 무엇을 그리는지 드러나게 한다
  let release = () => {};
  const held = new Promise<void>((r) => {
    release = r;
  });
  await page.route(`${SB}/rest/v1/rpc/join_space`, async (route) => {
    await held;
    await route.fallback();
  });
  await page.goto('/i/K7M2QX?go=1');
  // 기다리는 동안 보이는 것은 뼈대뿐(초대 카드가 아니다)
  await expect(page.locator('.hg-skelq .hg-skel').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: /초대했어요/ })).toHaveCount(0);
  await expect(page.getByText(/도모해 볼까 해/)).toHaveCount(0);
  release();
  await heading(page, '내 이름이나 애칭을 알려 주세요');
});

// 2026-12-31 확정 시안: 받은 초대 제목은 누가 초대했는지, 이름을 모르면 ‘파트너’
test('받은 초대(P-01): 보낸 사람 이름이 없으면 “파트너가 초대했어요” + 인용문, 공유 안내 없음', async ({
  page,
}) => {
  await mockSupabase(page);
  await page.route(`${SB}/rest/v1/rpc/invite_preview`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ inviter_nickname: null, status: 'ok' }]),
      headers: { 'Access-Control-Allow-Origin': '*' },
    }),
  );
  await page.goto('/i/K7M2QX');
  await heading(page, '파트너가 초대했어요');
  await expect(page.locator('.hg-invite-quote')).toHaveText('“우리 이제 미래를 좀 도모해 볼까 해…”');
  await expect(page.getByText(/숨긴 항목을 제외하고 공유해요/)).toHaveCount(0);
  await expect(page.locator('.hg-invite-eyebrow')).toHaveCount(0); // 미리보기 이름표는 O-70에서만
  await expect(page.getByRole('button', { name: '좋아, 함께 해보자' })).toBeVisible();
  await axe(page);
});
