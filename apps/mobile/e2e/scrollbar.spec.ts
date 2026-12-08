import { test, expect, type Page } from '@playwright/test';
import { mockOnboarding, seed } from './mocks';

// 스크롤바 정리(2026-11-29, DESIGN.md ‘스크롤 표시’, BottomSheet.md·AmountInput.md):
// 1) 세로 스크롤 칸(시트 본문, 칸 고르기 시트 연도 격자)은 시트 옆 여백까지 넓혀 떠 있는 스크롤 막대가 카드·칸 위에 겹치지 않게.
// 2) 가로로 미는 줄은 막대를 숨김.
// 3) 키패드 시트는 본문이 넘쳐도 금액 칸(위)과 키패드(아래)가 늘 보이고 그 사이만 스크롤.
const NOW = new Date('2026-10-07T10:00:00+09:00');

async function open(page: Page, path: string, w = 375, h = 667) {
  await page.setViewportSize({ width: w, height: h });
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-12-04 ‘두 시트 통일’로 이름·메모·누구 몫·지우기가 줄 상세(W-01d)로 가 시트는 금액 칸 + 키패드뿐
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
  await page.goto(path);
}

/** 지출 줄 금액 시트(2026-12-04부터 금액 칸 + 터치면 키패드) */
async function openSpendSheet(page: Page) {
  await page
    .getByRole('button', { name: /^식비 .*원/ })
    .first()
    .click();
  const dialog = page.getByRole('dialog', { name: '식비 금액' });
  await expect(dialog).toBeVisible();
  await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  return dialog;
}

/** 스크롤 칸 오른쪽 끝(막대 자리)과 그 안 내용 오른쪽 끝 사이, 시트 오른쪽 끝과 칸 오른쪽 끝 차이 */
async function gutter(page: Page, scroller: string) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement;
    const sheet = el.closest('.hg-sheet') as HTMLElement;
    const r = el.getBoundingClientRect();
    const right = Math.max(...[...el.children].map((c) => c.getBoundingClientRect().right));
    return {
      gap: Math.round(r.right - right),
      // 시트 안쪽 끝(넓은 창 카드는 1px 테두리 안)
      toSheetEdge: Math.round(sheet.getBoundingClientRect().right - sheet.clientLeft - r.right),
      sheetPad: Math.round(parseFloat(getComputedStyle(sheet).paddingRight)),
    };
  }, scroller);
}

for (const [label, w, h] of [
  ['좁은 창 375x667', 375, 667],
  ['넓은 창 가운데 카드 1024x768', 1024, 768],
] as const) {
  test(`W-01 지출 줄 금액 시트(${label}): 본문 스크롤 칸이 시트 끝까지, 내용과 막대 자리 사이 = 시트 옆 여백`, async ({
    page,
  }) => {
    await open(page, '/salary/plan/current', w, h);
    const dialog = await openSpendSheet(page);
    const g = await gutter(page, '.hg-sheet__body');
    expect(g.toSheetEdge).toBe(0);
    expect(g.sheetPad).toBe(24);
    expect(g.gap).toBe(24);
    // 금액 밑줄도 시트 옆 여백 24에서 끝남(왼쪽과 같게)
    for (const sel of ['.hg-amount']) {
      const side = await dialog
        .locator(sel)
        .first()
        .evaluate((el) => {
          const s = el.closest('.hg-sheet') as HTMLElement;
          const sr = s.getBoundingClientRect();
          const r = el.getBoundingClientRect();
          return [r.left - sr.left - s.clientLeft, sr.right - s.clientLeft - r.right].map(
            Math.round,
          );
        });
      expect(side, sel).toEqual([24, 24]);
    }
  });
}

// 2026-12-01: 앱 키패드는 터치 기기에서만(pointer coarse). 키패드 시트 검사는 터치를 켜고 돈다
test.describe('키패드 시트', () => {
  test.use({ hasTouch: true });

  // 2026-12-04 ‘두 시트 통일’로 이름·메모·누구 몫이 줄 상세(W-01d)로 가 시트는 금액 칸 + 키패드뿐이다.
  // 휴대폰 높이에서는 더 넘치지 않지만, 끝까지 스크롤해도 금액 칸과 키패드가 늘 보여야 하는 규칙은 그대로 본다
  test('W-01 용돈 금액 시트(375x667): 끝까지 스크롤해도 금액 칸과 키패드 첫 줄이 보이고 그 사이만 스크롤', async ({
    page,
  }) => {
    await open(page, '/salary/plan/current');
    const dialog = await openSpendSheet(page);
    const body = dialog.locator('.hg-sheet__body');
    const [client, scroll] = await body.evaluate((el) => [el.clientHeight, el.scrollHeight]);
    expect(scroll).toBeGreaterThanOrEqual(client);
    for (const to of ['end', 'top'] as const) {
      await body.evaluate((el, t) => el.scrollTo(0, t === 'end' ? el.scrollHeight : 0), to);
      const b = await body.boundingBox();
      // 2026-12-07 ADR 0013: ‘같이’ 줄은 금액 칸이 둘(내 몫·상대 몫)이라 위 칸을 본다
      const amount = await dialog.locator('.hg-amount').first().boundingBox();
      const key1 = await dialog.getByRole('button', { name: '1', exact: true }).boundingBox();
      const bTop = b?.y ?? 0;
      const bBottom = bTop + (b?.height ?? 0);
      // 금액 칸은 본문 위에 붙음(가려지지 않음), 키패드 첫 줄은 본문 안
      expect(amount?.y ?? -1).toBeGreaterThanOrEqual(bTop - 0.5);
      expect((amount?.y ?? 0) + (amount?.height ?? 0)).toBeLessThanOrEqual(bBottom);
      expect(key1?.y ?? -1).toBeGreaterThanOrEqual(bTop);
      expect((key1?.y ?? 0) + (key1?.height ?? 0)).toBeLessThanOrEqual(bBottom + 0.5);
      // 금액 칸과 ‘1’ 키 가운데를 누르면 그 칸이 잡힘(지나가는 카드가 위에 그려지지 않음)
      for (const sel of ['.hg-amount__value', '.hg-key']) {
        const hit = await dialog
          .locator(sel)
          .first()
          .evaluate((el) => {
            const r = el.getBoundingClientRect();
            const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return !!h && (h === el || el.contains(h));
          });
        expect(hit).toBe(true);
      }
    }
    // 키패드는 본문 맨 아래(2026-12-04: 시트에 남은 것은 금액 칸과 키패드뿐, ‘누구 몫이에요?’는 줄 상세 W-01d로)
    expect(
      await dialog.evaluate((el) => {
        const body = el.querySelector('.hg-sheet__body') as HTMLElement;
        const keypad = el.querySelector('.hg-keypad') as HTMLElement;
        const below = [...body.querySelectorAll('*')].filter(
          (x) =>
            !keypad.contains(x) &&
            x.getBoundingClientRect().height > 0 &&
            x.getBoundingClientRect().top >= keypad.getBoundingClientRect().bottom,
        );
        return below.length;
      }),
    ).toBe(0);
  });
});

test('칸 고르기 시트(S-11i 출생연도): 연도 스크롤 격자도 시트 끝까지, 칸은 옆 여백 24 안', async ({
  page,
}) => {
  await open(page, '/settings/me/birth-year');
  await page.locator('.hg-dline, button[aria-haspopup="dialog"]').first().click();
  const dialog = page.getByRole('dialog').last();
  await expect(dialog.locator('.hg-picksheet__grid.is-scroll')).toBeVisible();
  await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const g = await gutter(page, '.hg-picksheet__grid.is-scroll');
  expect(g.toSheetEdge).toBe(0);
  expect(g.gap).toBe(24);
  const left = await dialog
    .locator('.hg-picksheet__cell')
    .first()
    .evaluate((el) => {
      const s = el.closest('.hg-sheet') as HTMLElement;
      return Math.round(
        el.getBoundingClientRect().left - s.getBoundingClientRect().left - s.clientLeft,
      );
    });
  expect(left).toBe(24);
});

test('가로로 미는 줄은 스크롤 막대를 숨김(밑줄 탭, 알약 탭, 같이 모으기 카드, 숫자 카드 줄)', async ({
  page,
}) => {
  await open(page, '/');
  const widths = await page.evaluate(() =>
    ['hg-linetabs', 'hg-tabs', 'hg-together__track', 'hg-today__stats'].map((c) => {
      const el = document.createElement('div');
      el.className = c;
      el.style.overflowX = 'auto';
      document.body.append(el);
      const v = getComputedStyle(el).scrollbarWidth;
      el.remove();
      return [c, v];
    }),
  );
  for (const [c, v] of widths) expect(v, c).toBe('none');
});
