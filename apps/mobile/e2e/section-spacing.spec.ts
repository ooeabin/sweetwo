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
/** 각자 엔진으로 연결된 예빈(사람 탭이 보임) */
const withPartner = (db: MemDb) => {
  Object.assign(db.space ?? {}, {
    couple_state: 'connected',
    partner_nickname: '예빈',
    partner_income: 2_700_000,
  });
  db.partner = {
    id: 'yebin',
    nickname: '예빈',
    side: 'bride',
    employment: 'regular',
    monthly_income: 2_700_000,
    payday: 10,
    payday_last: false,
    allowance: 500_000,
  };
};
/** 월급 계획 없음(W-02·W-21 빈 상태) */
test('FormScreen(W-11·W-01e): 섹션 사이 32, 제목과 내용 12, 띠 8 + 보이는 위 32·아래 24(2026-11-27 간격 정리)', async ({
  page,
}) => {
  await open(page, '/salary/items/new');
  await expect(page.locator('.hg-form__sec').first()).toBeVisible();
  // 1단계(2026-12-02): 질문 줄에 ‘직접 정하기’ 버튼이 있어 아래 내용과 24(글자만인 줄은 12)
  expect(
    await gap(page, '.hg-form__sec:nth-of-type(1) .hg-form__q', '.hg-form__sec .hg-form__chips'),
  ).toBe(24);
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

// W-02 종이 체크리스트(2026-12-04): 홈·W-01t와 같은 회색 바탕 위 흰 상자 한 장이라
// 바깥은 상자 간격(머리 아래 16, 상자 사이 16), 안쪽은 상자 안 여백 24로 잰다.
test('W-02 종이: 머리 아래 16, 안쪽 위 24, 금액 아래 16, 밑줄 탭이 곧 목록 구분선, 종이 → 입금 줄 16', async ({
  page,
}) => {
  await open(page, '/salary');
  await expect(page.locator('.hg-w02paper')).toBeVisible();
  expect(await belowHead(page, '.hg-w02paper')).toBe(16);
  // 종이 안쪽 위 24(홈 상자 `--gap-box-in`과 같음)
  expect(
    await page
      .locator('.hg-w02paper')
      .evaluate(
        (p) =>
          (p.querySelector('.hg-w02hero') as HTMLElement).getBoundingClientRect().top -
          p.getBoundingClientRect().top,
      ),
  ).toBe(24);
  expect(await gap(page, '.hg-w02hero > :last-child', '.hg-linetabs')).toBe(16);
  // 밑줄 탭의 밑줄이 목록과의 구분선이라 사이를 띄우지 않음
  expect(await gap(page, '.hg-linetabs', '.hg-checklist__list')).toBe(0);
  expect(await gap(page, '.hg-w02paper', '.hg-incomeline')).toBe(16);
});

test('W-01(흰 바탕): 영역 사이 = 8px 회색 띠, 보이는 위 32(마지막 줄 글자) · 아래 24(묶음 머리 글자), 영역 안 위 여백 없음', async ({
  page,
}) => {
  await open(page, '/salary/plan/current');
  await expect(page.locator('.hg-plancard').first()).toBeVisible();
  // 상자 간격 = 위 32 − 줄 끝 안쪽 + 띠 8 + 아래 24. 2026-12-17: 저축·투자 줄 보조 줄(모은 금액)이
  // 없는 줄로 끝나면 안쪽이 12라 36
  expect(await gap(page, '.hg-plancard:nth-of-type(1)', '.hg-plancard:nth-of-type(2)')).toBe(44);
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
  expect(bands[1]?.above).toBe(28);
});

test('바탕: 홈 월 수입 히어로·월 수입 계획 템플릿·이번 달 수입 체크만 회색(surface-alt), 그 밖은 흰 바탕(surface)', async ({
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
  // 2026-12-14 사용자 결정 ‘월 수입 영역과 그 아래를 배경색으로 구분’: 홈 틀은 흰 바탕이고
  // 맨 위 월 수입 히어로(hg-inchero)만 색 판이다. 2026-12-17부터 그 판은 앱 회색(surface-alt)이 아니라
  // 월 수입 영역 전용 색(--home-income-surface)이라 W-01t·W-02 회색과 다르다
  const homeHero = await color('.hg-inchero');
  const incomeSurface = await page.evaluate(() => {
    const p = document.createElement('i');
    document.body.append(p);
    p.style.backgroundColor = 'var(--home-income-surface)';
    const c = getComputedStyle(p).backgroundColor;
    p.remove();
    return c;
  });
  expect(homeHero).toBe(incomeSurface);
  await page.goto('/salary/plan/current'); // 흰 바탕 기준(W-01, 다크는 canvas)
  await expect(page.locator('.hg-frame')).toBeVisible();
  const white = await color('.hg-frame');
  for (const path of ['/assets', '/assets/items?grp=cash', '/settings', '/settings/me']) {
    await page.goto(path);
    await expect(page.locator('.hg-frame')).toBeVisible();
    await expect(page.locator('.hg-frame')).not.toHaveClass(/hg-frame--alt/);
    expect(await color('.hg-frame')).toBe(white);
  }
  expect(homeHero).not.toBe(white);
  // 2026-12-03 월급 템플릿(W-01t), 2026-12-04 이번 달 월급 체크(W-02 종이)는 앱 회색(surface-alt) + 흰 상자
  const alt = await page.evaluate(() => {
    const p = document.createElement('i');
    document.body.append(p);
    p.style.backgroundColor = 'var(--surface-alt)';
    const c = getComputedStyle(p).backgroundColor;
    p.remove();
    return c;
  });
  expect(alt).not.toBe(white);
  for (const path of ['/salary/plan', '/salary']) {
    await page.goto(path);
    await expect(page.locator('.hg-frame')).toBeVisible();
    await expect(page.locator('.hg-frame')).toHaveClass(/hg-frame--alt/);
    expect(await color('.hg-frame')).toBe(alt);
  }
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

// S-13은 2026-11-30부터 ③ 자산·부채와 ④ 순위(연결됐을 때)만이라 연결된 상태로 봄
for (const path of ['/settings', '/salary/items/goal-h', '/settings/visibility']) {
  test(`띠 하나(${path}): 두께 8, 화면 끝까지, 보이는 위 32 · 아래 24`, async ({ page }) => {
    await open(page, path, path === '/settings/visibility' ? withPartner : undefined);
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
  ['/calendar/gifts', '.hg-linetabs'],
  ['/calendar/add', '.hg-form__sec'],
  // 2026-12-02 스테퍼 1단계는 요약 문장 없이 “1/2”부터
  ['/salary/items/new', '.hg-form__stephead'],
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
  ['/salary', '.hg-w02paper'],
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
  await open(page, '/settings/visibility');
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
  expect(r.text).toBe(16);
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
    ['F-03 폼', '/assets/new?side=asset', undefined],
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
