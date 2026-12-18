import { test, expect, type Page, type Route } from '@playwright/test';
import { mockOnboarding, mockSupabase, seed as seedHome } from './mocks';

// 뼈대 깜빡임(2026-12-08 사용자 결정 ‘0.2초 지연 + 0.4초 최소’, 13 공통 상태 5번):
// 데이터가 금방 와도 뼈대가 떴다 사라지지 않는다 — 0.2초 안에 오면 아예 안 보이고(CSS), 한 번 보였으면 0.4초는 유지한다.
const NOW = new Date('2026-10-07T10:00:00+09:00');
const SB = 'http://127.0.0.1:54399';

/** 월급 계획·확인 목록만 늦춘다(계정·공간은 그대로 받아 화면까지 들어간다) */
const slowPlan = (ms: number) => async (route: Route) => {
  if (/pay_checklist|salary_split|checklist/.test(route.request().url()))
    await new Promise((done) => setTimeout(done, ms));
  await route.fallback();
};

/**
 * 뼈대가 보인 시간(ms). 틀이 바뀌며(화면 문 뼈대 → 화면 뼈대) 한두 프레임 비는 때가 있어
 * ‘처음 본 때 ~ 마지막으로 본 때’로 잰다.
 */
async function watchSkeleton(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __skel: { at: number; last: number }; __stop?: boolean };
    w.__skel = { at: 0, last: 0 };
    w.__stop = false;
    const tick = () => {
      if (document.querySelector('.hg-skel')) {
        const t = performance.now();
        if (!w.__skel.at) w.__skel.at = t;
        w.__skel.last = t;
      }
      if (!w.__stop) requestAnimationFrame(tick);
    };
    tick();
  });
}
const skelSpan = async (page: Page) => {
  await page.evaluate(() => {
    (window as unknown as { __stop: boolean }).__stop = true;
  });
  return page.evaluate(() => {
    const s = (window as unknown as { __skel: { at: number; last: number } }).__skel;
    return s.at ? s.last - s.at : 0;
  });
};

test('뼈대는 한 번 보이면 0.4초는 유지된다(떴다 사라지지 않음)', async ({ page }, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seedHome(db);
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
  // 0.08초면 전에는 뼈대가 잠깐 떴다 사라졌다(깜빡임). 이제는 0.4초를 채운다
  await page.route(`${SB}/**`, slowPlan(80));
  await page.goto('/salary');
  await watchSkeleton(page);
  await expect(page.locator('.hg-skelpaper').first()).toBeVisible();
  await expect(page.locator('.hg-w02paper').first()).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.hg-skel')).toHaveCount(0);
  expect(await skelSpan(page)).toBeGreaterThan(350);
});

test('뼈대는 0.2초 뒤에 천천히 보인다(그 안에 오면 못 보고 지나감)', async ({ page }, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seedHome(db);
  await page.route(`${SB}/**`, slowPlan(2_000));
  await page.goto('/salary');
  await expect(page.locator('.hg-skel').first()).toBeVisible();
  // 0.2초 지연 뒤에 천천히 나타난다(‘동작 줄이기’면 바로 보임).
  // 요소를 그때그때 다시 찾고(화면 문 뼈대 → 화면 뼈대로 바뀌며 앞의 요소는 떨어져 나간다),
  // **돌고 있는 애니메이션이 아니라 CSS 값**을 본다 — 느린 기계에서는 벌써 끝나 있을 수 있다
  const anim = await page.evaluate(() => {
    const e = document.querySelector('.hg-skel');
    if (!e) return null;
    const cs = getComputedStyle(e);
    return { name: cs.animationName, delay: cs.animationDelay };
  });
  expect(anim?.name).toBe('hg-skel-in');
  expect(anim?.delay).toBe('0.2s');
});

// 2026-12-11 사용자 제보 “스켈레톤이 생겼다가 번쩍이면서 없어지고 다시 생기는 등”:
// 웹에서 앱을 통째로 다시 읽고 들어올 때(소셜 로그인 복귀) `index.html`의 첫 자리(.hg-boot)를
// React가 지운 뒤 A-01이 0.3초 동안 빈 화면을 그려 그 사이가 번쩍였다.
// DOM을 지켜보다가 ‘첫 자리도 없고 뼈대도 없는’ 순간이 한 번이라도 있으면 실패한다
test('소셜 로그인 복귀: 첫 자리 → 뼈대로 빈 틈 없이 이어짐', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('sweetwo.pending-provider', 'google');
    localStorage.setItem('sb-session-code-verifier', JSON.stringify('e2e-verifier'));
    localStorage.setItem('sweetwo.started', '1');
    const w = window as unknown as { __gap: boolean };
    w.__gap = false;
    const check = () => {
      if (!document.body) return;
      const boot = document.querySelector('.hg-boot');
      const skel = document.querySelectorAll('.hg-skel').length;
      // 첫 자리가 사라졌는데 뼈대도 글자도 없으면 그 순간이 빈 화면이다
      if (!boot && skel === 0 && !document.body.innerText.trim()) w.__gap = true;
    };
    const start = () => {
      check();
      new MutationObserver(check).observe(document.documentElement, {
        subtree: true,
        childList: true,
      });
    };
    if (document.documentElement) start();
    else document.addEventListener('DOMContentLoaded', start);
  });
  await mockSupabase(page, { loginState: { state: 'new', needs_email: false } });
  await page.goto('/auth/callback?code=e2e-code');
  await expect(page.getByRole('heading', { name: '약관에 동의해 주세요' })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __gap: boolean }).__gap)).toBe(false);
});

// 2026-12-11 사용자 제보 “카카오로 로그인 눌렀는데 스켈레톤 깜빡임 생김”(이미 로그인 정보가 있어
// 제공자가 바로 돌려보내는 빠른 길): 첫 자리 바 → 질문 화면 뼈대 → 약관으로 **뼈대가 두 번 바뀌어**
// 깜빡였다. 앱을 통째로 다시 읽고 들어오는 길은 처음 보인 바를 그대로 두고 한 번만 바뀌어야 한다.
// 지나간 모양을 모아 두고(시간에 기대지 않음) ‘바 → 화면’ 한 번인지 본다
test('소셜 로그인 복귀: 뼈대가 두 번 바뀌지 않음(바 → 화면 한 번)', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('sweetwo.pending-provider', 'kakao');
    localStorage.setItem('sb-session-code-verifier', JSON.stringify('e2e-verifier'));
    localStorage.setItem('sweetwo.started', '1');
    const w = window as unknown as { __shapes: string[] };
    w.__shapes = [];
    const check = () => {
      if (!document.body) return;
      const what = document.querySelector('.hg-boot')
        ? 'boot'
        : document.querySelector('.hg-skelq')
          ? 'skelq'
          : document.body.innerText.trim()
            ? 'screen'
            : 'blank';
      if (w.__shapes[w.__shapes.length - 1] !== what) w.__shapes.push(what);
    };
    const start = () => {
      check();
      new MutationObserver(check).observe(document.documentElement, {
        subtree: true,
        childList: true,
      });
    };
    if (document.documentElement) start();
    else document.addEventListener('DOMContentLoaded', start);
  });
  await mockSupabase(page, { loginState: { state: 'new', needs_email: false } });
  await page.goto('/auth/callback?code=e2e-code');
  await expect(page.getByRole('heading', { name: '약관에 동의해 주세요' })).toBeVisible();
  const shapes = await page.evaluate(
    () => (window as unknown as { __shapes: string[] }).__shapes,
  );
  // 빈 화면도 없고, 바에서 화면으로 한 번만 바뀐다(질문 뼈대로 갈아타지 않는다)
  expect(shapes).not.toContain('blank');
  expect(shapes).not.toContain('skelq');
});
