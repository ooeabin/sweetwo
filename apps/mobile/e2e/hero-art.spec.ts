import { test, expect, type Page } from '@playwright/test';
import { axe } from './axe';
import { mockSupabase } from './mocks';

// A-02 로그인 히어로 그림(2026-11-30 사용자 결정): 워드마크 대신 커플 고양이 그림 hero-couple. O-01 시작은 워드마크 그대로.
// 라이트·다크 파일을 겹쳐 두고 테마로 하나만 보임(docs/design/components/AuthLayout.md ‘히어로’). 장식이라 alt 없음, 뜻은 캐치프레이즈

const CATCH = '둘이서 만드는 달콤한 자산파이';
const hero = (page: Page) => page.locator('.hg-auth--hero .hg-auth__heroart');
const headY = async (page: Page) =>
  (await page.getByRole('heading', { name: CATCH }).boundingBox())?.y ?? -1;

async function expectHero(page: Page, dark: boolean) {
  const box = hero(page);
  await expect(box).toBeVisible();
  const light = box.locator('img.hg-illu__light');
  const darkImg = box.locator('img.hg-illu__dark');
  const shown = dark ? darkImg : light;
  await expect(shown).toBeVisible();
  await expect(dark ? light : darkImg).toBeHidden();
  expect(await shown.getAttribute('src')).toMatch(
    dark ? /hero-couple-dark/ : /hero-couple(?!-dark)/,
  );
  expect(await shown.getAttribute('alt')).toBe('');
  await expect
    .poll(() => shown.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
    .toBeGreaterThan(0);
  // 워드마크는 A-02 히어로에서 빠짐
  await expect(page.locator('.hg-auth--hero').getByRole('img', { name: 'sweeTwo' })).toHaveCount(0);
  // 크기: 좁은 창 184, 768 이상 200. 비율 600:357. 가로 가운데
  const vw = page.viewportSize()?.width ?? 0;
  const r = await box.boundingBox();
  if (!r) throw new Error('no box');
  const w = vw >= 768 ? 200 : 184;
  expect(Math.round(r.width)).toBe(w);
  expect(Math.abs(r.height - (w * 357) / 600)).toBeLessThan(1.5);
  expect(Math.abs(r.x + r.width / 2 - vw / 2)).toBeLessThan(2);
  // 위치: 그림 위는 64px 이상, 바로 아래 캐치프레이즈
  expect(r.y).toBeGreaterThanOrEqual(63);
  const y = await headY(page);
  expect(y).toBeGreaterThan(r.y + r.height);
  expect(y - (r.y + r.height)).toBeLessThanOrEqual(33);
}

test('O-01은 워드마크, A-02는 고양이 그림(라이트·다크 파일), 캐치프레이즈는 같은 높이', async ({
  page,
}, info) => {
  const dark = info.project.name === 'dark';
  await mockSupabase(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: CATCH })).toBeVisible();
  const start = page.locator('.hg-auth--hero');
  await expect(start.getByRole('img', { name: 'sweeTwo' })).toBeVisible();
  await expect(hero(page)).toHaveCount(0);
  const o01 = await headY(page);
  await page.getByRole('button', { name: '시작하기' }).click();
  await expect(page.getByRole('button', { name: 'Apple로 계속하기', exact: true })).toBeVisible();
  await expectHero(page, dark);
  // O-01 → A-02에서 캐치프레이즈가 움직이지 않음
  expect(Math.abs((await headY(page)) - o01)).toBeLessThan(1);
  expect((await axe(page)).violations).toEqual([]);
});

test('A-02: 다크 테마로 바뀌면 다크 파일로 바꿔 끼움', async ({ page }) => {
  await mockSupabase(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await page.getByRole('button', { name: '시작하기' }).click();
  await expectHero(page, false);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('[data-theme="dark"]').first()).toBeAttached();
  await expectHero(page, true);
});
