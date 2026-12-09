import { test, expect, type Locator, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { emitAuth, fakeBridge } from './fake-bridge';
import { mockOnboarding, mockSupabase, SB, seed } from './mocks';
import { pickDate } from './wheel';

// 상태·완료 그림 4장(2026-12-02, docs/design/assets/Illustrations.md 1번 표): 크레용 질감 물건 그림이 들어와
// 숨겨 두던 96px 자리가 다시 그려짐. A-03 대기 `status-wait`(찻잔), A-06 앱 잠금 묻기·A-08 `status-lock`(자물쇠),
// O-60 준비 끝 `done-check`(출발 깃발), O-55 알림 허용 `status-push`(종). 3배 파일 + @2x(srcset), 다크 전용 파일 없음.
// 장식이라 alt 빈 값, 뜻은 제목.
// 2026-12-02 두 번째 묶음 10장(같은 크기 맞춤): A-01 업데이트 `status-update`(오렌지 도는 화살표, 2026-12-03)·점검 `status-maintenance`(렌치)·
// 오프라인 `status-offline`(구름), A-07 오류 `status-error`(라바콘)·합류 불가 `status-invite-blocked`(티켓)·
// 이미 시작한 기록 `status-has-records`(서류철), A-06 Face ID `status-faceid`(얼굴 인식 가이드 선, 다크 전용 파일)·지문 `status-fingerprint`(손),
// A-08 새 기기 `status-newdevice`(노트북), A-02 계정 삭제 취소 `status-restore`(열린 문).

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

const art = (page: Page) => page.locator('img.hg-auth__art');

test('A-01 업데이트 필요: 도는 화살표 그림 status-update 96px, axe', async ({ page }) => {
  await mockSupabase(page, { minVersionWeb: '9.0.0' });
  await page.goto('/');
  const title = '새 버전으로 업데이트해 주세요';
  await heading(page, title);
  await expectArt(page, art(page), 'status-update', title);
  await axe(page);
});

test('A-01 점검 중: 렌치 그림 status-maintenance 96px, axe', async ({ page }) => {
  const now = Date.now();
  await mockSupabase(page, {
    maintenance: { starts: new Date(now - 3_600_000).toISOString(), ends: '2099-01-01T06:00:00Z' },
  });
  await page.goto('/');
  const title = '지금 점검 중이에요';
  await heading(page, title);
  await expectArt(page, art(page), 'status-maintenance', title);
  await axe(page);
});

test('A-01 오프라인(로그인 전): 구름 그림 status-offline 96px, axe', async ({ page }) => {
  await mockSupabase(page);
  // 서버로 가는 요청은 모두 끊고(화면 파일은 그대로), 브라우저도 오프라인이라 알림
  await page.route(/\/(rest|auth|realtime|storage|functions)\/v1\//, (r) =>
    r.abort('internetdisconnected'),
  );
  await page.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false }),
  );
  await page.goto('/');
  const title = '인터넷에 연결하면 로그인할 수 있어요';
  await heading(page, title);
  await expectArt(page, art(page), 'status-offline', title);
  await axe(page);
});

test('A-07 초대 정보를 못 불러옴: 라바콘 그림 status-error 96px, axe', async ({ page }) => {
  await mockSupabase(page);
  await page.route(`${SB}/rest/v1/rpc/invite_preview`, (route) =>
    route.fulfill({ status: 500, body: '{}', headers: { 'Access-Control-Allow-Origin': '*' } }),
  );
  await page.goto('/i/K7M2QX');
  const title = '잠시 문제가 생겼어요';
  await expect(page.getByRole('heading', { name: title })).toBeVisible({ timeout: 15_000 });
  await expectArt(page, art(page), 'status-error', title);
  await axe(page);
});

test('A-07 합류 불가: 빨간 티켓 그림 status-invite-blocked 96px, axe', async ({ page }) => {
  await mockSupabase(page);
  await page.route(`${SB}/rest/v1/rpc/invite_preview`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ inviter_nickname: '찬우', status: 'expired' }]),
      headers: { 'Access-Control-Allow-Origin': '*' },
    }),
  );
  await page.goto('/i/K7M2QX');
  const title = '초대가 만료됐어요. 새 코드를 요청해 주세요';
  await heading(page, title);
  await expectArt(page, art(page), 'status-invite-blocked', title);
  await axe(page);
});

test('A-07 내가 만든 초대 코드는 제목 아래 작은 한 줄로 표시', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.route(`${SB}/rest/v1/rpc/join_space`, (route) =>
    route.fulfill({ status: 200, json: 'own_code', headers: { 'Access-Control-Allow-Origin': '*' } }),
  );

  await page.goto('/i/E9RXG4');
  await page.getByRole('button', { name: '좋아, 함께 해보자' }).click();
  await heading(page, '내가 만든 초대 코드예요');
  const code = page.getByText('초대 코드 E9RXG4', { exact: true });
  await expect(code).toBeVisible();
  await expect(code).toHaveCSS('font-size', '13px');
  await expect(page.locator('.hg-codecells')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '홈으로 가기' })).toBeVisible();
  await expect(page.getByRole('button', { name: '코드 다시 입력하기' })).toBeVisible();
  await axe(page);
});

test('A-07 이미 시작한 기록: 서류철 그림 status-has-records 96px, axe', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.me, {
    nickname: '예빈',
    space_id: 'space-solo',
    monthly_income: 2_700_000,
    payday: 10,
    onboarding_done_at: '2026-10-01T00:00:00Z',
  });
  db.assets.push({
    id: 'a-y',
    space_id: 'space-solo',
    side: 'asset',
    grp: 'deposit',
    kind: 'saving',
    name: '예빈 적금',
    amount: 5_000_000,
    owner: 'person',
    owner_user_id: db.me.id,
    visibility: 'all',
    deleted_at: null,
  });
  await page.goto('/i/K7M2QX');
  await page.getByRole('button', { name: '좋아, 함께 해보자' }).click();
  const title = '이미 시작한 기록이 있어요';
  await heading(page, title);
  await expectArt(page, art(page), 'status-has-records', title);
  await axe(page);
});

/** A-06 앱 잠금 묻기 → 켜기 → PIN 두 번 → 생체 인증 묻기 */
async function toBio(page: Page, kind: 'face' | 'fingerprint') {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await fakeBridge(page, { signedIn: true, pin: null, bio: { kind } });
  await page.goto('/');
  await heading(page, '앱 잠금을 켤까요?');
  await page.getByRole('button', { name: '켜기' }).click();
  await heading(page, '앱을 열 때 쓸 PIN 6자리를 정해 주세요');
  await page.keyboard.type('258036');
  await heading(page, '같은 PIN을 한 번 더 입력해 주세요');
  await page.keyboard.type('258036');
}

test('A-06 Face ID: 얼굴 인식 가이드 그림 status-faceid 96px, 다크는 밝은 회색 -dark 파일, axe', async ({
  page,
}) => {
  await toBio(page, 'face');
  const title = 'Face ID로도 풀까요?';
  await heading(page, title);
  // 다크 전용 파일이 있어 두 장을 겹쳐 두고 테마로 하나만 보임(Illustration hg-illu)
  const dark = test.info().project.name === 'dark';
  const box = page.locator('.hg-illu.hg-auth__art');
  await expect(box).toHaveCount(1);
  const shown = box.locator(dark ? 'img.hg-illu__dark' : 'img.hg-illu__light');
  await expect(box.locator(dark ? 'img.hg-illu__light' : 'img.hg-illu__dark')).toBeHidden();
  await expectArt(page, shown, dark ? 'status-faceid-dark' : 'status-faceid', title);
  await axe(page);
});

test('A-06 지문: 손 그림 status-fingerprint 96px, axe', async ({ page }) => {
  await toBio(page, 'fingerprint');
  const title = /^지문으로도 풀까요\?$/;
  await heading(page, title);
  await expectArt(page, art(page), 'status-fingerprint', title);
  await axe(page);
});

test('A-08 새 기기 로그인: 노트북 그림 status-newdevice 96px, axe', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.sessions.push({
    id: 's-new',
    user_agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537',
    created_at: '2026-10-07T01:00:00Z',
    last_used_at: '2026-10-07T01:00:00Z',
    current: false,
  });
  await page.goto('/new-device/s-new');
  const title = '새 기기에서 로그인했어요';
  await heading(page, title);
  await expectArt(page, art(page), 'status-newdevice', title);
  await axe(page);
});

test('A-02 계정 삭제 취소: 열린 문 그림 status-restore 96px, axe', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.me.status = 'deletion_requested';
  await page.goto('/');
  const title = '계정 삭제를 취소할까요?';
  await heading(page, title);
  await expectArt(page, art(page), 'status-restore', title);
  await axe(page);
});
