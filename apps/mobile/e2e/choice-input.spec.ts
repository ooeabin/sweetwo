import { test, expect } from '@playwright/test';
import { mockOnboarding, seed } from './mocks';

// 입력 고르기 토글(2026-11-24 사용자 결정): 회색 판 + 흰 알약(hg-seg) 없음, F 떠 있는 흰 알약, 밑줄 글자 칸, 빠른 금액 칩은 고른 표시 없음. 휴대폰 크기, light.
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const NOW = new Date('2026-10-07T10:00:00+09:00');

/** W-01 식비 줄 금액 시트 열기(키패드 확인용) */
async function openSpendSheet(page: import('@playwright/test').Page) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/salary/plan/current');
  await page.getByRole('button', { name: /^식비 .*원/ }).first().click();
  return page.getByRole('dialog');
}

test('고르기는 F 떠 있는 흰 알약(W-01e), 빠른 금액 칩은 늘 회색(W-11)', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'light', '색 수치는 light만');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-12-03 ‘어떻게 챙겨요?’를 없앤 뒤 입력 고르기가 남은 곳은 ‘누구 몫이에요?’(연결된 두 사람)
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
  await page.goto('/salary/plan/current');
  await page.getByRole('button', { name: '+ 지출 추가' }).click();
  await page.getByRole('group', { name: '지출 이름' }).getByRole('button', { name: '월세' }).click();
  const choice = page.locator('.hg-choice').first();
  await expect(choice).toBeVisible();
  await expect(page.locator('.hg-seg')).toHaveCount(0);
  const m = await page.evaluate(() => {
    const css = (e: Element | null) => getComputedStyle(e as HTMLElement);
    const box = document.querySelector('.hg-choice:not(.hg-choice--rows)');
    const sel = document.querySelector('.hg-choice:not(.hg-choice--rows) .hg-choice__item.is-on');
    const off = document.querySelector(
      '.hg-choice:not(.hg-choice--rows) .hg-choice__item:not(.is-on)',
    );
    const r0 = sel?.getBoundingClientRect();
    const r1 = off?.getBoundingClientRect();
    return {
      plateRadius: css(box).borderTopLeftRadius,
      platePad: css(box).paddingTop,
      plateBg: css(box).backgroundColor,
      gap: r0 && r1 ? Math.abs(r1.left - r0.right) : -1,
      h: Math.round(r1?.height ?? 0),
      radius: css(off).borderTopLeftRadius,
      offBorder: css(off).borderTopWidth,
      offBg: css(off).backgroundColor,
      onBg: css(sel).backgroundColor,
      onShadow: css(sel).boxShadow !== 'none',
      onWeight: css(sel?.querySelector('.hg-choice__label') ?? null).fontWeight,
      offWeight: css(off?.querySelector('.hg-choice__label') ?? null).fontWeight,
    };
  });
  // F 떠 있는 흰 알약: 판 radius 16·안쪽 4·칸 사이 4·칸 높이 44 radius 12, 테두리 없음, 고른 칸 흰 바탕 + 그림자 + 700
  expect(m).toEqual({
    plateRadius: '16px',
    platePad: '4px',
    plateBg: 'rgb(249, 247, 244)', // 따뜻한 회색(surface-alt, 2026-12-17 한 단계 밝게)
    gap: 4,
    h: 44,
    radius: '12px',
    offBorder: '0px',
    offBg: 'rgba(0, 0, 0, 0)',
    onBg: 'rgb(255, 255, 255)',
    onShadow: true,
    onWeight: '700',
    offWeight: '400',
  });
  // 빠른 금액 칩(+10만)은 눌러도 고른 표시·aria-pressed 없음(칩이 있는 곳은 W-11 매달 금액)
  await page.goto('/salary/items/new');
  await page.getByRole('button', { name: '적금', exact: true }).click();
  const quick = page
    .getByRole('group', { name: /빠른 금액/ })
    .getByRole('button', { name: '+10만' });
  await quick.click();
  await expect(page.locator('.hg-quick .is-selected')).toHaveCount(0);
  await expect(quick).not.toHaveAttribute('aria-pressed', /.*/);
});

// 앱 숫자 키패드는 터치 기기에서만(2026-12-01 사용자 결정, 12 Q3 7번). 예전 기준은 창 너비 768이라
// 태블릿은 터치인데 OS 키보드가 뜨고, 데스크톱에서 창만 줄여도 앱 키패드가 떴음
test('앱 키패드는 터치에서만: 좁은 창(터치)은 앱 키패드 + inputMode none', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'narrow', '터치 기기');
  const sheet = await openSpendSheet(page);
  await expect(sheet.getByLabel('숫자 키패드')).toBeVisible();
  await expect(sheet.getByRole('textbox', { name: '식비 금액' })).toHaveAttribute(
    'inputmode',
    'none',
  );
});

test('앱 키패드는 터치에서만: 마우스는 창을 좁혀도 기기 숫자 자판', async ({ page }, info) => {
  test.skip(info.project.name !== 'light', '마우스·트랙패드');
  await page.setViewportSize({ width: 390, height: 844 });
  const sheet = await openSpendSheet(page);
  await expect(sheet.getByLabel('숫자 키패드')).toHaveCount(0);
  await expect(sheet.getByRole('textbox', { name: '식비 금액' })).toHaveAttribute(
    'inputmode',
    'numeric',
  );
});
