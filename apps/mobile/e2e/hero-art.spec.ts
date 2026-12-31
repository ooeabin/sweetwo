import { test, expect, type Page } from '@playwright/test';
import { axe } from './axe';
import { mockSupabase } from './mocks';
import { settled } from './motion';

// A-02는 빵 차에 있는 고양이 그림(hero-couple)을 라이트·다크에서 함께 쓴다.
// 장식이라 alt는 빈 값이고, 뜻은 제목이 전한다.
// 2026-12-30 사용자 확정 시안: 캐치프레이즈는 O-01에만, 초대 없이 들어온 A-02 제목은 “로그인할 계정을 골라 주세요”

const CATCH = '둘이서 만드는 달콤한 자산파이';
const LOGIN = '로그인할 계정을 골라 주세요';
const hero = (page: Page) => page.locator('.hg-auth--hero .hg-auth__heroart');
const headY = async (page: Page, name = LOGIN) =>
  (await page.getByRole('heading', { name }).boundingBox())?.y ?? -1;

async function expectHero(page: Page) {
  const box = hero(page);
  await expect(box).toBeVisible();
  await expect(box).toHaveAttribute('src', /hero-couple(?!-dark)/);
  await expect(box).toHaveAttribute('alt', '');
  await expect
    .poll(() => box.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
    .toBeGreaterThan(0);
  // 워드마크는 A-02 히어로에서 빠짐
  await expect(page.locator('.hg-auth--hero').getByRole('img', { name: 'sweeTwo' })).toHaveCount(0);
  // 2026-12-10: 로그인·온보딩 화면도 전환 칸 안이라 들어오는 동안 20px 밀려 있다. 자리를 재기 전에 멈춤을 기다린다
  await settled(page);
  // 화면 너비별 크기와 비율 600:357. 가로 가운데
  const vw = page.viewportSize()?.width ?? 0;
  const r = await box.boundingBox();
  if (!r) throw new Error('no box');
  const w = vw >= 768 ? 216 : 200;
  expect(Math.round(r.width)).toBe(w);
  expect(Math.abs(r.height - (w * 357) / 600)).toBeLessThan(1.5);
  expect(Math.abs(r.x + r.width / 2 - vw / 2)).toBeLessThan(2);
  // 위치: 그림 위는 64px 이상, 바로 아래 캐치프레이즈
  expect(r.y).toBeGreaterThanOrEqual(63);
  const y = await headY(page);
  expect(y).toBeGreaterThan(r.y + r.height);
  expect(y - (r.y + r.height)).toBeLessThanOrEqual(33);
}

test('O-01은 워드마크, A-02는 빵 차 그림, 제목은 같은 높이', async ({ page }) => {
  await mockSupabase(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: CATCH })).toBeVisible();
  const start = page.locator('.hg-auth--hero');
  await expect(start.getByRole('img', { name: 'sweeTwo' })).toBeVisible();
  await expect(hero(page)).toHaveCount(0);
  const o01 = await headY(page, CATCH);
  await page.getByRole('button', { name: '시작하기' }).click();
  await expect(page.getByRole('button', { name: 'Apple로 계속하기', exact: true })).toBeVisible();
  await expectHero(page);
  // O-01 → A-02에서 제목 자리가 움직이지 않음
  expect(Math.abs((await headY(page)) - o01)).toBeLessThan(1);
  expect((await axe(page)).violations).toEqual([]);
});

test('A-02: 다크 테마로 바뀌어도 같은 빵 차 그림을 표시함', async ({ page }) => {
  await mockSupabase(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await page.getByRole('button', { name: '시작하기' }).click();
  await expectHero(page);
  const src = await hero(page).getAttribute('src');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('[data-theme="dark"]').first()).toBeAttached();
  await expectHero(page);
  expect(await hero(page).getAttribute('src')).toBe(src);
});
