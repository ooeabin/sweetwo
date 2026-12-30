import { goOffline } from './offline';
import { test, expect } from '@playwright/test';
import { axe } from './axe';
import { asReturningFromProvider, mockSupabase } from './mocks';

// 로그인, 가입 흐름(docs/spec/15-login-signup.md). Supabase 응답은 흉내 낸다.

const noA11yViolations = async (page: import('@playwright/test').Page) => {
  const r = await axe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};

test('첫 방문: O-01 → A-02', async ({ page }) => {
  await mockSupabase(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '둘이서 만드는 달콤한 자산파이' })).toBeVisible();
  // 2026-12-30 사용자 확정 시안: O-01 도움말은 정확히 두 줄
  await expect(page.getByRole('img', { name: 'sweeTwo' })).toBeVisible();
  const o01Help = page.locator('.hg-auth__help');
  // 문구의 줄바꿈(\n)을 core splitSentences가 줄마다 hg-sent로 나눈다
  await expect(o01Help.locator('.hg-sent')).toHaveText([
    '매달 수입을 어떻게 쓸지 함께 정하고',
    '두 사람의 자산을 한눈에 확인해요',
  ]);
  await noA11yViolations(page);
  await page.getByRole('button', { name: '시작하기' }).click();
  // A-02(초대 없이): 캐치프레이즈 대신 할 일 제목 + 도움말 한 줄(2026-12-30)
  await expect(page.getByRole('heading', { name: '로그인할 계정을 골라 주세요' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '둘이서 만드는 달콤한 자산파이' })).toHaveCount(0);
  const a02Help = page.locator('.hg-auth__help');
  await expect(a02Help).toHaveText('처음이라면 회원가입으로 이어져요');
  await expect(a02Help.locator('.hg-sent')).toHaveCount(0); // 한 줄
  // 제공자 공식 문구 그대로(2026-11-10). ‘최근 사용’ 말풍선은 이름에 붙지 않음
  for (const name of ['카카오로 3초 만에 로그인', 'Google로 계속하기', 'Apple로 계속하기']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeEnabled();
  }
  await expect(page.getByRole('checkbox', { name: '이 기기에서 로그인 유지' })).toHaveCount(0);
  await noA11yViolations(page);
});

test('A-01: 최소 지원 버전 미만이면 업데이트 안내', async ({ page }) => {
  await mockSupabase(page, { minVersionWeb: '9.0.0' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '새 버전으로 업데이트해 주세요' })).toBeVisible();
  await page.getByRole('button', { name: '업데이트 없이 보기만 할게요' }).click();
  await expect(page.getByRole('heading', { name: '둘이서 만드는 달콤한 자산파이' })).toBeVisible();
});

test('A-01: 점검 시간이면 점검 안내, 끝나는 시각', async ({ page }) => {
  const now = Date.now();
  await mockSupabase(page, {
    maintenance: {
      starts: new Date(now - 3_600_000).toISOString(),
      ends: '2099-01-01T06:00:00Z',
    },
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '지금 점검 중이에요' })).toBeVisible();
  await expect(page.getByText('15:00에 끝나요')).toBeVisible();
  await expect(page.getByRole('button', { name: '다시 시도' })).toBeVisible();
  await noA11yViolations(page);
});

test('신규 가입: 카카오 이메일 거부 → A-04 → A-05 → 온보딩 O-03(2026-11-10 O-10 없앰)', async ({
  page,
}) => {
  let signup: Record<string, unknown> | undefined;
  await mockSupabase(page, {
    loginState: { state: 'new', needs_email: true },
    signup: (b) => (signup = b),
  });
  await asReturningFromProvider(page, 'kakao');
  // 복귀 페이지는 세션을 만드는 동안 빈 화면이 아니라 기다리는 자리(2026-12-10·12-11 사용자 제보).
  // 토큰을 0.25초 만에 내주게 해, 그 자리가 **마운트하자마자** 그려지지 않으면 못 보게 만든다.
  // 2026-12-11: 그 자리는 질문 화면 뼈대가 아니라 첫 자리와 같은 바(.hg-boot)다 — 바 → 질문 뼈대 →
  // 화면으로 두 번 바뀌면 깜빡이기 때문(skeleton-flicker.spec.ts에서 따로 지킨다)
  await page.route('**/auth/v1/token*', async (r) => {
    await new Promise((ok) => setTimeout(ok, 250));
    await r.fallback();
  });
  await page.goto('/auth/callback?code=e2e-code');
  await expect(page.locator('.hg-boot')).toBeVisible(); // 빈 화면이 아니라 첫 자리와 같은 바

  await expect(page.getByRole('heading', { name: '알림 받을 이메일을 알려 주세요' })).toBeVisible();
  const next = page.getByRole('button', { name: '다음' });
  const email = page.getByLabel('알림 이메일');
  await email.fill('chanwoo@mail');
  await email.blur();
  await expect(page.getByText('이메일 주소를 다시 확인해 주세요')).toBeVisible();
  await expect(next).toBeDisabled();
  await email.fill(' ChanWoo@Mail.com ');
  await next.click();

  await expect(page.getByRole('checkbox', { name: '모두 동의해요(선택 포함)' })).toBeVisible();
  // 2026-12-30 사용자 확정 시안: 제목 아래 도움말 한 줄
  await expect(page.getByRole('heading', { name: '약관에 동의해 주세요' })).toBeVisible();
  await expect(page.locator('.hg-q__help')).toHaveText(
    '파트너가 합류하면 월 수입과 월 수입 계획을 함께 봐요',
  );
  const agree = page.getByRole('button', { name: '동의하고 계속하기' });
  await expect(agree).toBeDisabled();
  await page.getByRole('checkbox', { name: '[필수] 이용약관' }).click();
  await page.getByRole('checkbox', { name: '[필수] 개인정보 수집·이용' }).click();
  await expect(agree).toBeDisabled();
  await page.getByRole('checkbox', { name: '[필수] 파트너와 우리 둘 공간 공유' }).click();
  await expect(agree).toBeDisabled(); // 만 18세 확인도 필수(A-05 2a)
  await page.getByRole('checkbox', { name: '[필수] 만 18세 이상이에요' }).click();
  await expect(page.getByRole('checkbox', { name: '모두 동의해요(선택 포함)' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await noA11yViolations(page);
  await agree.click();

  await expect(page.getByRole('heading', { name: '내 이름이나 애칭을 알려 주세요' })).toBeVisible();
  expect(signup).toMatchObject({
    p_provider: 'kakao',
    p_notify_email: 'chanwoo@mail.com',
    p_marketing: false,
  });
});

test('다른 소셜로 가입된 계정이면 막고 가입한 방법을 알려 준다', async ({ page }) => {
  await mockSupabase(page, { loginState: { state: 'provider_conflict', provider: 'kakao' } });
  await asReturningFromProvider(page, 'google');
  await page.goto('/auth/callback?code=e2e-code');
  await expect(page.getByText('이미 카카오로 가입한 이메일이에요')).toBeVisible();
  // 카카오 버튼은 노란색 그대로, 안내는 그 버튼 위 말풍선
  const kakao = page.getByRole('button', { name: '카카오로 3초 만에 로그인', exact: true });
  await expect(kakao).toHaveAccessibleDescription('이미 카카오로 가입한 이메일이에요');
  await expect(kakao).toHaveClass(/hg-btn--kakao/);
  await expect(kakao.locator('.hg-auth__bubble')).toHaveText('이미 카카오로 가입한 이메일이에요');
});

test('제공자 화면에서 취소하면 A-02에 안내', async ({ page }) => {
  await mockSupabase(page);
  await asReturningFromProvider(page, 'kakao');
  await page.goto('/auth/callback?error=access_denied');
  await expect(page.getByText('로그인을 취소했어요')).toBeVisible();
});

test('앱 로그인 복귀 페이지는 code와 state를 딥링크로 넘긴다', async ({ page }) => {
  await mockSupabase(page);
  await page.goto('/auth/callback?from=app&state=s1&code=c1');
  await expect(page.getByRole('heading', { name: '로그인을 마쳤어요' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'sweeTwo 열기' })).toHaveAttribute(
    'href',
    'sweetwo://auth/callback?state=s1&code=c1',
  );
});

// 2026-11-10 워드마크는 번들 안 data: URL이라 네트워크가 끊겨도 보임(전에는 깨진 이미지에 “sweeTwo” 글자).
// 2026-11-30 워드마크는 O-01에만(A-02 히어로는 고양이 그림 파일, 앱에서는 번들 안 파일이라 네트워크와 상관없음)
test('O-01 오프라인: 워드마크가 네트워크 없이 보임', async ({ page }) => {
  await mockSupabase(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: '시작하기' })).toBeVisible();
  await goOffline(page);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  const mark = page.getByRole('img', { name: 'sweeTwo' }).first();
  await expect(mark).toBeVisible();
  expect(await mark.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  // 2026-11-30 질감 webp(40px 자리 파일도 번들 안 data: URL)
  expect(await mark.getAttribute('src')).toMatch(/^data:image\/webp/);
  await page.getByRole('button', { name: '시작하기' }).click();
  await expect(page.getByText('인터넷에 연결되면 할 수 있어요')).toBeVisible();
});
