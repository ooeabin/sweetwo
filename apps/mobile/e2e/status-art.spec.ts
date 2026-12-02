import { test, expect, type Locator, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { emitAuth, fakeBridge } from './fake-bridge';
import { mockOnboarding, mockSupabase, seed } from './mocks';
import { pickDate } from './wheel';

// 상태·완료 그림 4장(2026-12-02, docs/design/assets/Illustrations.md 1번 표): 크레용 질감 물건 그림이 들어와
// 숨겨 두던 96px 자리가 다시 그려짐. A-03 대기 `status-wait`(찻잔), A-06 앱 잠금 묻기·A-08 `status-lock`(자물쇠),
// O-60 준비 끝 `done-check`(출발 깃발), O-55 알림 허용 `status-push`(종). 3배 파일 + @2x(srcset), 다크 전용 파일 없음.
// 장식이라 alt 빈 값, 뜻은 제목.

const NOW = new Date('2026-10-07T10:00:00+09:00');

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const heading = (page: Page, name: string | RegExp) =>
  expect(page.getByRole('heading', { name })).toBeVisible();

/** 96px 그림 한 장: 파일 이름, @2x srcset, alt 빈 값, 실제로 읽힘, 제목 위 */
async function expectArt(page: Page, img: Locator, key: string, title: string | RegExp) {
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
    .toEqual([96, 96]);
  const r = await img.boundingBox();
  const h = await page.getByRole('heading', { name: title }).boundingBox();
  expect((r?.y ?? 0) + (r?.height ?? 0)).toBeLessThanOrEqual(h?.y ?? 0);
}

test('A-03 브라우저 로그인 대기: 찻잔 그림 status-wait 96px, axe', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await fakeBridge(page, { signedIn: false });
  await mockSupabase(page);
  await page.goto('/login');
  await page.getByRole('button', { name: '카카오로 3초 만에 로그인', exact: true }).click();
  await expect(page).toHaveURL(/\/login\/wait$/);
  const title = '브라우저에서 로그인 중이에요';
  await heading(page, title);
  await expectArt(page, page.locator('img.hg-auth__art'), 'status-wait', title);
  await axe(page);
});

test('A-06 앱 잠금 묻기·A-08 다시 로그인: 자물쇠 그림 status-lock 96px, axe', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await fakeBridge(page, { signedIn: true, pin: null });
  await page.goto('/');
  const ask = '앱 잠금을 켤까요?';
  await heading(page, ask);
  await expectArt(page, page.locator('img.hg-auth__art'), 'status-lock', ask);
  await axe(page);
  // 같은 그림을 A-08에서도 씀
  await page.getByRole('button', { name: '나중에 할게요' }).click();
  await expect(page).toHaveURL(/\/$/);
  await emitAuth(page, { type: 'signed_out', reason: 'expired' });
  await expect(page).toHaveURL(/\/session-expired$/);
  const expired = page.locator('img.hg-auth__art');
  await expect(expired).toBeVisible();
  expect(await expired.getAttribute('src')).toContain('status-lock@2x');
});

/** O-03 → O-11 → O-12 → O-31 350만 → O-32 → O-55 */
async function toPush(page: Page) {
  await page.goto('/');
  await page.getByLabel('내 이름이나 애칭을 알려 주세요').fill('찬우');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByRole('radio', { name: '연애 중이에요' }).click();
  await heading(page, '연애를 시작한 날은 언제예요?');
  await pickDate(page, '연애를 시작한 날은 언제예요?', '2024-03-02');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('한 달 실수령액은 얼마예요?').fill('3500000');
  await page.getByRole('button', { name: '다음' }).click();
  await heading(page, '월급날은 며칠이에요?');
  await page.getByRole('button', { name: '다음' }).click();
}

test('O-55 알림 허용 종 그림 status-push, O-60 준비 끝 깃발 그림 done-check 96px, axe', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(NOW);
  await mockOnboarding(page, { now: NOW });
  await fakeBridge(page, { signedIn: true, pin: null });
  await toPush(page);
  const push = /알려 드릴까요\?$/;
  await heading(page, push);
  await expectArt(page, page.locator('img.hg-auth__art'), 'status-push', push);
  await axe(page);
  await page.getByRole('button', { name: '나중에 할게요' }).click();
  const ready = '찬우님, 준비가 끝났어요';
  await heading(page, ready);
  await expectArt(page, page.locator('img.hg-doneart'), 'done-check', ready);
  await axe(page);
});
