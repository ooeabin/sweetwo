import { test, expect, type Page } from '@playwright/test';
import { mockOnboarding, seed } from './mocks';

// 2026-11-29 휴대폰 브라우저 아래 띠(StickyBar.md·BottomSheet.md ‘레이아웃 화면 아래’): 아래 도구 막대가 떠 있는 브라우저는
// 레이아웃 화면 아래(도구 막대 뒤)까지 페이지를 그린다. 아래 고정 주 버튼 바와 시트 바탕이 그 자리까지 불투명하게 이어지는지,
// 작은 높이에서 시트 본문은 안에서 스크롤되고 버튼 묶음에 가리는 줄이 없는지 본다.
const NOW = new Date('2026-10-07T10:00:00+09:00');
const LIFT = 48; // 도구 막대가 덮는 높이 흉내

async function open(page: Page, path: string, income?: number, joined = false) {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  if (income) Object.assign(db.me, { monthly_income: income });
  // 연결된 두 사람이면 줄 시트에 ‘누구 몫이에요?’가 더 붙어 본문이 넘침(2026-12-02 자동 줄을 없애 시트가 짧아짐)
  if (joined) {
    Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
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
  }
  await page.goto(path);
}

/** 토큰 색(rgb) */
async function tokenRgb(page: Page, token: string) {
  return page.evaluate((t) => {
    const probe = document.createElement('i');
    probe.style.color = `var(${t})`;
    document.body.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return (c.match(/\d+/g) ?? []).slice(0, 3).map(Number);
  }, token);
}

/** 화면의 한 구역이 모두 한 색으로 칠해졌는지(스크린숏 픽셀을 캔버스로 읽음). 다른 색 픽셀 수를 돌려줌 */
async function offPixels(
  page: Page,
  clip: { x: number; y: number; width: number; height: number },
  rgb: number[],
) {
  const png = (await page.screenshot({ clip, animations: 'disabled' })).toString('base64');
  return page.evaluate(
    async ({ src, rgb }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${src}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      if (!ctx) return -1;
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let off = 0;
      for (let i = 0; i < d.length; i += 4) {
        const diff =
          Math.abs((d[i] ?? 0) - (rgb[0] ?? 0)) +
          Math.abs((d[i + 1] ?? 0) - (rgb[1] ?? 0)) +
          Math.abs((d[i + 2] ?? 0) - (rgb[2] ?? 0));
        if (diff > 6) off += 1;
      }
      return off;
    },
    { src: png, rgb },
  );
}

test('W-11 스크롤한 채: 주 버튼 바가 화면 아래에 붙고 바 아래(도구 막대 뒤 자리)도 불투명 바탕', async ({
  page,
}) => {
  await open(page, '/salary/items/new', 5_000_000);
  // 2026-12-02 스테퍼: 1단계는 주 버튼이 없어 2단계(매달 금액)부터 봄(1단계 칩은 저축·투자 종류)
  await page.getByRole('button', { name: '적금', exact: true }).click();
  const bar = page.locator('.hg-stickybar');
  await expect(page.getByRole('button', { name: '추가하기' })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 200));
  const box = await bar.boundingBox();
  expect(box).not.toBeNull();
  // 바 아래 끝 = 화면 아래, 버튼 아래 16(+ 안전 영역)은 바 안
  expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(667);
  const hit = await page.evaluate(() => {
    const el = document.elementFromPoint(187, window.innerHeight - 4);
    return !!el?.closest('.hg-stickybar');
  });
  expect(hit).toBe(true);
  const surface = await tokenRgb(page, '--surface');
  const bg = await bar.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).toBe(`rgb(${surface.join(', ')})`);
  // 바탕이 바 아래로 이어 칠해짐(스크롤 길이는 그대로)
  const before = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.addStyleTag({ content: `.hg-stickybar { bottom: ${LIFT}px !important; }` });
  // 끝까지 내리지 않아 바 아래 자리에 본문(접힌 선택 줄)이 지나가는 상태
  await page.evaluate(() => window.scrollTo(0, 100));
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(before);
  const raised = await bar.boundingBox();
  expect(Math.round((raised?.y ?? 0) + (raised?.height ?? 0))).toBe(667 - LIFT);
  // 바 폭 안쪽(옆 여백 밖 묶음 띠는 제외) 바 아래가 모두 바탕색: 스크롤된 본문 글자가 비치지 않음
  expect(
    await offPixels(
      page,
      {
        x: Math.ceil(raised?.x ?? 0),
        y: 667 - LIFT,
        width: Math.floor(raised?.width ?? 0),
        height: LIFT,
      },
      surface,
    ),
  ).toBe(0);
});

// 2026-12-02 자동 줄을 없애 시트 본문이 짧아짐. 2026-12-03 줄 설정을 없애 더 짧아졌고,
// 2026-12-04 ‘두 시트 통일’로 이름·메모·지우기까지 줄 상세(W-01d)로 옮겨 이제는 본문이 넘치지 않는다.
// 넘치든 아니든 지켜야 할 것(버튼 묶음은 본문 밖, 마지막 줄이 가리지 않음, 시트 아래도 바탕)을 본다
test.describe('터치', () => {
  test.use({ hasTouch: true });
  test('W-01 지출 줄 금액 시트(375x667): 본문은 안에서만 스크롤, 버튼 묶음에 가리는 줄 없음, 시트 아래도 바탕', async ({
    page,
  }) => {
    await open(page, '/salary/plan/current', undefined, true);
    await page
      .getByRole('button', { name: /^식비 .*원/ })
      .first()
      .click();
    const dialog = page.getByRole('dialog', { name: '식비 금액' });
    await expect(dialog).toBeVisible();
    await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const sheet = await dialog.boundingBox();
    expect(Math.round((sheet?.y ?? 0) + (sheet?.height ?? 0))).toBe(667);
    const body = dialog.locator('.hg-sheet__body');
    const actions = dialog.locator('.hg-sheet__actions');
    // 본문이 길어지면 시트 밖이 아니라 본문 안에서만 스크롤된다(넘치지 않으면 둘이 같음)
    const [client, scroll] = await body.evaluate((el) => [el.clientHeight, el.scrollHeight]);
    expect(scroll).toBeGreaterThanOrEqual(client);
    expect(await body.evaluate((el) => getComputedStyle(el).overflowY)).toBe('auto');
    // 본문 끝까지 스크롤해도 마지막 줄(2026-12-04부터 키패드 맨 아랫줄)이 버튼 묶음 위에 다 보이고, 그 자리를 누르면 그 줄이 잡힘
    await body.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    const row = dialog.locator('.hg-keypad .hg-key').last();
    const r = await row.boundingBox();
    const a = await actions.boundingBox();
    const b = await body.boundingBox();
    expect((r?.y ?? 0) + (r?.height ?? 0)).toBeLessThanOrEqual(
      (b?.y ?? 0) + (b?.height ?? 0) + 0.5,
    );
    expect((b?.y ?? 0) + (b?.height ?? 0)).toBeLessThanOrEqual((a?.y ?? 0) + 0.5);
    const topHit = await row.evaluate((el) => {
      const rc = el.getBoundingClientRect();
      const hit = document.elementFromPoint(rc.left + rc.width / 2, rc.top + rc.height / 2);
      return !!hit && (el === hit || el.contains(hit) || hit.contains(el));
    });
    expect(topHit).toBe(true);
    // 버튼 묶음 뒤로 본문이 지나가지 않음(묶음은 본문 밖, 시트 바탕 위)
    expect(await actions.evaluate((el) => !!el.closest('.hg-sheet__body'))).toBe(false);
    // 막(scrim)을 도구 막대 높이만큼 올려도 그 아래는 시트 바탕(브라우저가 다른 색을 가져가 도구 막대를 물들이지 않게)
    const surface = await tokenRgb(page, '--surface');
    await page.addStyleTag({ content: `.hg-scrim--sheet { bottom: ${LIFT}px !important; }` });
    expect(await offPixels(page, { x: 0, y: 667 - LIFT, width: 375, height: LIFT }, surface)).toBe(
      0,
    );
  });
});
