import { test, expect, type Page } from '@playwright/test';
import { type MemDb, emptyV22, mockOnboarding, mockSaving, newSavingDb, seed } from './mocks';
import { bandGaps, belowHead, bottomBarGap, headBox } from './spacing';

// 영역 간격 기준(2026-11-24, DESIGN.md ‘영역 간격’): 대표 화면의 영역 사이를 getBoundingClientRect로 단언한다. 휴대폰 크기, light.
test.use({ viewport: { width: 390, height: 844 } });
const NOW = new Date('2026-10-07T10:00:00+09:00');

/** B.top − A.bottom (px, 소수 첫째 자리까지) */
async function gap(page: Page, a: string, b: string) {
  return page.evaluate(
    ([sa, sb]: [string, string]) => {
      const A = document.querySelector(sa);
      const B = document.querySelector(sb);
      if (!A || !B) return null;
      return (
        Math.round((B.getBoundingClientRect().top - A.getBoundingClientRect().bottom) * 10) / 10
      );
    },
    [a, b] as [string, string],
  );
}

async function open(page: Page, path: string, prep?: (db: MemDb) => void) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.v22 = emptyV22();
  prep?.(db);
  const sv = newSavingDb();
  await mockSaving(page, db, sv, String(db.me.id));
  await page.goto(path);
  // 자리를 재는 검사라 뼈대가 지나간 뒤에 잰다(2026-12-08 ‘0.2초 지연 + 0.4초 최소’)
  await expect(page.locator('.hg-skel')).toHaveCount(0);
}
/** 월급 계획 없음(W-02·W-21 빈 상태) */
test('FormScreen(W-11·W-01e): 섹션 사이 32, 제목과 내용 12, 띠 8 + 보이는 위 32·아래 24(2026-11-27 간격 정리)', async ({
  page,
}) => {
  await open(page, '/salary/items/new');
  await expect(page.locator('.hg-form__sec').first()).toBeVisible();
  // 1단계: 질문 줄이 글자만이라 아래 내용과 12
  // (2026-12-28 ‘직접 정하기도 칩으로’로 질문 줄 오른쪽 버튼이 없어져 24 → 12)
  expect(
    await gap(page, '.hg-form__sec:nth-of-type(1) .hg-form__q', '.hg-form__sec .hg-form__chips'),
  ).toBe(12);
  // 2단계 섹션 사이 32는 질문이 둘인 지출 추가(W-01e: 매달 얼마씩 + 누구 몫, 연결된 두 사람)에서 잼
  // (2026-12-03 ‘어떻게 챙겨요?’를 없애 미합류면 2단계 질문이 하나뿐)
  await open(page, '/salary/plan/current', (db) => {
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
  });
  await page.getByRole('button', { name: '+ 지출 추가' }).click();
  await page.getByRole('button', { name: '월세', exact: true }).click();
  expect(await gap(page, '.hg-form__sec:nth-of-type(1)', '.hg-form__sec:nth-of-type(2)')).toBe(32);
  await page.goto('/salary/items/new');
  await page.getByRole('button', { name: '적금', exact: true }).click();
  const folds = page.locator('.hg-form__folds');
  await expect(folds).toBeVisible();
  const band = await page.evaluate(() => {
    const f = document.querySelector('.hg-form__folds') as HTMLElement;
    const r = f.getBoundingClientRect();
    const first = f.querySelector('.hg-form__fold') as HTMLElement;
    return {
      bandH: parseFloat(getComputedStyle(f, '::before').height),
      toRow:
        first.getBoundingClientRect().top -
        r.top -
        parseFloat(getComputedStyle(f, '::before').height),
    };
  });
  expect(band.bandH).toBe(8);
  // 띠 → 접힌 줄 상자 8 + 줄 안 글자까지 16 = 보이는 24
  expect(band.toRow).toBe(8);
});

test('W-02 포스트잇: 머리 아래 16, 요약 안 12, 요약과 포스트잇 사이 16', async ({
  page,
}) => {
  await open(page, '/salary');
  await expect(page.locator('.hg-w02paper')).toHaveCount(2);
  expect(await belowHead(page, '.hg-w02summary')).toBe(16);
  // 2026-12-28 W-02 요약 정리: 요약 상자 안(금액 줄 ↔ 밑줄 탭)은 12, 상자끼리는 그대로 16
  expect(await gap(page, '.hg-w02hero > :last-child', '.hg-w02summary .hg-linetabs')).toBe(12);
  // 2026-12-18: 종이는 그림자를 모양대로 주려고 감싼 자리(hg-w02paperwrap) 안에 들어갔다
  expect(await gap(page, '.hg-w02summary', '.hg-w02paperwrap:nth-child(2)')).toBe(16);
  expect(await gap(page, '.hg-w02paperwrap:nth-child(2)', '.hg-w02paperwrap:nth-child(3)')).toBe(16);
  // 2026-12-18 사용자 결정 “이번 달 수입 영역도 제거”: 포스트잇 아래 입금 줄은 없다
  await expect(page.locator('.hg-incomeline')).toHaveCount(0);
});

test('W-01(흰 바탕): 영역 사이 = 8px 회색 띠, 보이는 위 32(마지막 줄 글자) · 아래 24(묶음 머리 글자), 영역 안 위 여백 없음', async ({
  page,
}) => {
  await open(page, '/salary/plan/current');
  await expect(page.locator('.hg-plancard').first()).toBeVisible();
  // 요약 → 저축·투자 상자 간격 = 위 32 − 범례 마지막 줄 끝 안쪽 6(줄 32, 글자 20) + 띠 8 + 24
  // (2026-12-29 ‘W-01 요약 A안’. 예전 44는 영수증 줄 끝 안쪽 20을 요약에도 그대로 쓰던 값이라 보이는 간격이 32가 아니었음)
  expect(await gap(page, '.hg-plancard:nth-of-type(1)', '.hg-plancard:nth-of-type(2)')).toBe(58);
  // 저축·투자 → 지출 = 위 32 − 줄 끝 안쪽 20 + 띠 8 + 아래 24(2026-12-03: 묶음 끝이 ‘+ 추가’ 줄에서 영수증 줄로 바뀜)
  expect(await gap(page, '.hg-plancard:nth-of-type(2)', '.hg-plancard:nth-of-type(3)')).toBe(44);
  const band = await page.evaluate(() => {
    const c = document.querySelectorAll('.hg-plancard')[1] as HTMLElement;
    const b = getComputedStyle(c, '::before');
    return { h: b.height, bg: b.backgroundColor, pad: getComputedStyle(c).paddingTop };
  });
  expect(band.h).toBe('8px');
  expect(band.bg).not.toBe('rgba(0, 0, 0, 0)');
  expect(band.pad).toBe('0px');
  const bands = await bandGaps(page);
  expect(bands.length).toBe(2);
  for (const b of bands) expect(b.below).toBe(24);
  expect(bands[0]?.above).toBe(32); // 범례 마지막 줄 글자 → 띠(2026-12-29)
  expect(bands[1]?.above).toBe(28);
});

test('바탕: 홈 월 수입 영역, 템플릿 보관함, 이번 달 수입 체크의 종이', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await open(page, '/');
  await expect(page.locator('.hg-frame')).toHaveClass(/hg-frame--alt/);
  // 화면이 바뀌는 사이 틀이 다시 그려지면 떨어진 요소의 빈 값을 읽을 수 있어 locator.evaluate + poll로 다시 읽음
  const read = (sel: string) =>
    page
      .locator(sel)
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  const color = async (sel: string) => {
    let v = '';
    await expect.poll(async () => (v = await read(sel))).not.toBe('');
    return v;
  };
  const themeColors = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.hidden = true;
    document.body.append(probe);
    probe.style.backgroundColor = 'var(--income-surface)';
    const homeIncome = getComputedStyle(probe).backgroundColor;
    probe.style.backgroundColor = 'var(--surface-alt)';
    const alternate = getComputedStyle(probe).backgroundColor;
    probe.style.backgroundColor = 'var(--surface)';
    const surface = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return { homeIncome, alternate, surface };
  });
  expect(await color('.hg-inchero')).toBe(themeColors.homeIncome);
  expect(themeColors.homeIncome).not.toBe(themeColors.alternate);
  await page.goto('/salary/plan/current'); // 흰 바탕 기준(W-01, 다크는 canvas)
  await expect(page.locator('.hg-frame')).toBeVisible();
  const white = await color('.hg-frame');
  for (const path of ['/assets', '/assets/items?side=asset', '/settings', '/settings/me']) {
    await page.goto(path);
    await expect(page.locator('.hg-frame')).toBeVisible();
    await expect(page.locator('.hg-frame')).not.toHaveClass(/hg-frame--alt/);
    expect(await color('.hg-frame')).toBe(white);
  }
  expect(themeColors.homeIncome).not.toBe(white);
  await page.goto('/salary/plan');
  await expect(page.locator('.hg-tpllist')).toBeVisible();
  expect(await color('.hg-frame')).toBe(themeColors.alternate);

  await page.goto('/salary');
  await expect(page.locator('.hg-w02paper').first()).toBeVisible();
  expect(await color('.hg-frame')).toBe(themeColors.surface);
  expect(await color('body')).toBe(themeColors.surface);
  // 2026-12-18: 종이 바탕은 모양(잘린 모서리)과 그림자를 맡은 뒤 레이어(::before)가 칠한다
  const paperBg = await page
    .locator('.hg-w02paper')
    .first()
    .evaluate((el) => getComputedStyle(el, '::before').backgroundColor);
  expect(paperBg).toBe(themeColors.homeIncome);
});

test('시트: 제목 아래 24, 영역 사이 24', async ({ page }) => {
  await open(page, '/');
  const sheetGap = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.className = 'hg-sheet';
    document.body.append(probe);
    const g = getComputedStyle(probe).rowGap;
    probe.remove();
    return g;
  });
  expect(sheetGap).toBe('24px');
});

test('FormScreen 아래 고정 주 버튼: 윗변 위 32는 바탕으로 채우고, 스크롤 중에도 내용이 그 안에 안 보임', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await open(page, '/assets/new?side=asset');
  // 2026-12-21 ‘폴더 선택만’: 1단계에는 주 버튼이 없다(폴더를 고르면 2단계)
  await page
    .getByRole('group', { name: '묶음', exact: true })
    .getByRole('button', { name: '현금성', exact: true })
    .click();
  const bar = page.locator('.hg-stickybar');
  await expect(bar).toBeVisible();
  const r = await page.evaluate(() => {
    const b = document.querySelector('.hg-stickybar') as HTMLElement;
    const btn = b.querySelector('button') as HTMLElement;
    window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2);
    const bt = btn.getBoundingClientRect().top;
    const x = btn.getBoundingClientRect().left + 20;
    const probe = (dy: number) => !!document.elementFromPoint(x, bt - dy)?.closest('.hg-stickybar');
    return {
      pad: parseFloat(getComputedStyle(b).paddingTop),
      bg: getComputedStyle(b).backgroundColor,
      fade: getComputedStyle(b, '::before').height,
      solid: [4, 16, 31].every(probe),
    };
  });
  expect(r.pad).toBe(32);
  expect(r.bg).not.toBe('rgba(0, 0, 0, 0)');
  expect(r.fade).toBe('16px');
  expect(r.solid).toBe(true);
});

// ── 간격 정리(2026-11-27 사용자 결정, DESIGN.md ‘간격 정리 2026-11-27’) ──

// 2026-12-22 ‘공개 범위 기능 없애자’: S-13에는 ④ 순위 한 묶음만 남아 띠·줄 자(尺)로 쓰지 않는다
for (const path of ['/settings', '/salary/items/goal-h']) {
  test(`띠 하나(${path}): 두께 8, 화면 끝까지, 보이는 위 32 · 아래 24`, async ({ page }) => {
    await open(page, path);
    await expect(page.locator('.hg-frame')).toBeVisible();
    // 띠가 생겼더라도 **위 내용이 다 그려진 뒤**에 잰다: 줄이 뒤늦게 붙으면 첫 띠 위에 글자가 없어
    // 간격이 Infinity로 잡힌다(2026-12-09, 받아 두는 화면이 늘며 드러난 깜빡임)
    await expect
      .poll(async () => (await bandGaps(page))[0]?.above ?? Number.POSITIVE_INFINITY)
      .toBeLessThan(1_000);
    const bands = await bandGaps(page);
    for (const b of bands) {
      expect(b.height).toBe(8);
      expect([b.left, b.right]).toEqual([0, 390]);
    }
    // 첫 띠는 56 줄·글자 사이라 위 32, 아래 24. 아래는 글자 줄 상자가 56 줄 안에서 가운데 맞춰질 때
    // 반 픽셀이 남는 줄(접힌 줄 22px)이 있어 24~25로 반올림된다
    expect(bands[0]?.above).toBe(32);
    expect(bands[0]?.below).toBeGreaterThanOrEqual(24);
    expect(bands[0]?.below).toBeLessThanOrEqual(25);
  });
}

const HEAD_CASES: [string, string][] = [
  ['/salary/plan/current', '.hg-plansum'],
  // 2026-12-04: W-10은 한 화면 입력 틀(금액 칸 + 접힌 줄)이라 첫 상자가 그 폼
  ['/salary/items/goal-h', '.hg-form--inline'],
  ['/calendar/add', '.hg-form__sec'],
  // 2026-12-02 스테퍼 1단계는 요약 문장 없이 질문부터(2026-12-29 ‘1/2’는 머리 아래 줄이 아니라 질문 줄 오른쪽)
  ['/salary/items/new', '.hg-form__sec'],
];
for (const [path, first] of HEAD_CASES) {
  test(`머리 하나(${path}): 맨 위 0, 높이 56, ‹ 칸 왼쪽 8, 머리 아래 첫 상자 24`, async ({
    page,
  }) => {
    await open(page, path);
    await expect(page.locator(first).first()).toBeVisible();
    await expect.poll(() => headBox(page)).toMatchObject({ top: 0, bottom: 56, backLeft: 8 });
    await expect.poll(() => belowHead(page, first)).toBe(24);
  });
}

// 회색 바탕 화면(홈과 같은 `surface-alt` + 흰 상자)은 머리 아래 첫 상자가 16(상자 간격)
for (const [path, first] of [
  ['/salary/plan', '.hg-tpllist'],
  ['/salary', '.hg-w02summary'],
] as [string, string][]) {
  test(`머리 하나(회색 바탕 ${path}): 맨 위 0, 높이 56, 머리 아래 첫 상자 16`, async ({ page }) => {
    await open(page, path);
    await expect(page.locator(first).first()).toBeVisible();
    await expect.poll(() => headBox(page)).toMatchObject({ top: 0, bottom: 56 });
    await expect.poll(() => belowHead(page, first)).toBe(16);
  });
}

test('묶음 머리 → 첫 줄: 머리 상자 바로 아래 줄 상자(보이는 16), 마지막 줄 → ‘+ 추가’ 상자 0(F-02)', async ({
  page,
}) => {
  // 2026-12-22: S-13 자산 묶음이 없어져 같은 모양(묶음 머리 + 줄 목록)인 보안(S-15)으로 잰다
  await open(page, '/settings/security');
  const head = page.locator('section.hg-stack > .hg-sechead').first();
  await expect(head).toBeVisible();
  const r = await head.evaluate((h) => {
    const t = (h.querySelector('.hg-sechead__title') as HTMLElement).getBoundingClientRect();
    const row = (h.nextElementSibling as HTMLElement).querySelector('.hg-listrow') as HTMLElement;
    const label = row.querySelector('.hg-listrow__label') as HTMLElement;
    return {
      box: Math.round(row.getBoundingClientRect().top - h.getBoundingClientRect().bottom),
      title: Math.round(t.bottom - h.getBoundingClientRect().bottom),
      text: Math.round(label.getBoundingClientRect().top - t.bottom),
    };
  });
  expect(r.box).toBe(0);
  expect(r.title).toBe(0);
  // 보이는 글자 사이는 줄 모양에 따라 12(한 줄 ListRow)~16(보조 줄이 있는 줄).
  // 예전에는 S-13 자산 줄(보조 줄 있음)로 16을 쟀는데, 2026-12-22 ‘공개 범위 기능 없애자’로 그 줄이 없어졌다
  expect(r.text).toBeGreaterThanOrEqual(12);
  expect(r.text).toBeLessThanOrEqual(16);
});

// 2026-12-02: W-11은 스테퍼라 1단계에 주 버튼이 없음(고르면 바로 2단계) → 칩을 하나 고르고 잼
const BAR_CASES: [string, string, ((db: MemDb) => void) | undefined, ((p: Page) => Promise<void>)?][] =
  [
    // 2026-12-04 ‘월급 일괄 확인 제거’: W-02 진행 중에는 아래 고정 주 버튼이 없다(줄마다 체크).
    // W-02 빈 상태는 2026-12-07 ADR 0013으로 아래 고정 바가 ‘주 버튼 + 글자 버튼’ 둘이라(맨 아래가 글자 버튼이고
    // 글자 버튼은 44 누름칸이 음수 margin으로 바닥까지 겹침) 이 단일-주-버튼 자(尺)로 재지 않는다.
    // 두 버튼이 844 안에 드는지는 first-run-empty.spec.ts가 확인한다
    [
      'W-11 폼',
      '/salary/items/new',
      undefined,
      (p) => p.getByRole('button', { name: '적금', exact: true }).click(),
    ],
    ['Y-07 폼', '/calendar/add', undefined],
    // 2026-12-21 ‘폴더 선택만’: F-03 1단계(폴더 고르기)에는 주 버튼이 없어 폴더를 고른 2단계에서 잰다
    [
      'F-03 폼',
      '/assets/new?side=asset',
      undefined,
      (p) =>
        p
          .getByRole('group', { name: '묶음', exact: true })
          .getByRole('button', { name: '현금성', exact: true })
          .click(),
    ],
  ];
test('상태 화면(CS-19) 아래 꽉 찬 주 버튼도 아래 끝 → 화면 아래 16', async ({ page }) => {
  await open(page, '/calendar/nowhere/really');
  await expect(page.locator('.hg-auth__actions .hg-btn--primary')).toBeVisible();
  await expect.poll(() => bottomBarGap(page)).toBe(16);
});

for (const [name, path, prep, step] of BAR_CASES) {
  test(`아래 고정 주 버튼(${name}): 아래 끝 → 화면 아래 16(브라우저는 안전 영역 0)`, async ({
    page,
  }) => {
    await open(page, path, prep);
    if (step) await step(page);
    await expect(page.locator('.hg-stickybar .hg-btn--primary').first()).toBeVisible();
    await expect.poll(() => bottomBarGap(page)).toBe(16);
  });
}

test('시트 안 옆 여백 24(화면과 같게)', async ({ page }) => {
  await open(page, '/salary/plan/current');
  await page
    .getByRole('button', { name: /^식비 / })
    .first()
    .click();
  const sheet = page.getByRole('dialog', { name: '식비 금액' });
  await expect(sheet).toBeVisible();
  const pad = await sheet.evaluate((d) => {
    const s = (d.closest('.hg-sheet') ?? d) as HTMLElement;
    const cs = getComputedStyle(s);
    return [cs.paddingLeft, cs.paddingRight, cs.borderLeftWidth];
  });
  expect(pad).toEqual(['24px', '24px', '0px']);
});
