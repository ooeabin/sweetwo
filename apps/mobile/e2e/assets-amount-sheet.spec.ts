import { test, expect, type Locator, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding } from './mocks';

// 자산 파일 시트 2단계(docs/spec/23-assets.md ‘F-04 고치기·지우기’, design BottomSheet ‘자산 파일 시트 2단계’,
// 2026-12-29 사용자 결정 ‘변경 후 잔액 줄’): 키패드 아래 회색 “2,000,000원 → 2,500,000원” 대신
// 빠른 금액 칩 아래·키패드 바로 위에 얇은 선 + ‘변경 후 잔액’(13 slate) + 바뀐 뒤 금액(17/700 ink).
// 금액 칸 아래 읽기 줄(“50만 원”)은 본문 위에 붙은 칸의 흰 그림자에 잘리지 않는다.
// 앱 키패드는 터치에서만 뜨므로 좁은 창(narrow) 프로젝트에서만 본다.

const NOW = new Date('2026-10-07T10:00:00+09:00');

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};

function seed(db: MemDb) {
  Object.assign(db.me, {
    nickname: '찬우',
    side: 'groom',
    employment: 'regular',
    monthly_income: 3_500_000,
    payday: 25,
    allowance: 500_000,
    onboarding_step: 'O-67',
    onboarding_done_at: '2026-08-20T01:00:00Z',
    space_id: 'space-1',
    asset_share_default: 'all',
  });
  db.space = {
    id: 'space-1',
    created_by: db.me.id,
    couple_state: 'connected',
    partner_nickname: '예빈',
    marriage_status: 'married',
    partner_income: 2_700_000,
    partner_income_estimated: false,
    partner_income_unknown: false,
    fixed_total: 1_000_000,
    living_budget: 550_000,
    loan_repayment: 300_000,
    split_mode: 'custom',
    split_ratio: 60,
    split_deferred: false,
    account_mode: 'roles',
    base_day: null,
    base_day_last: false,
  };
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
  const me = String(db.me.id);
  db.assets.push({
    id: 'c1',
    side: 'asset',
    grp: 'cash',
    kind: 'bank',
    name: '생활비 통장',
    amount: 2_000_000,
    principal: null,
    rate_estimated: false,
    maturity_date: null,
    monthly_payment: null,
    interest_rate: null,
    paid_count: null,
    pay_from: null,
    goal_id: null,
    estimated: false,
    owner: 'person',
    owner_user_id: me,
    created_by: me,
    visibility: 'all',
    status: 'held',
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-10-01T00:00:00Z',
    deleted_at: null,
  });
}

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error(`boundingBox 없음: ${String(l)}`);
  return b;
};

/** 요소 네 귀퉁이(안쪽 1px)가 모두 그 요소(또는 그 안)로 잡히는지 — 붙은 칸·키패드에 가리지 않았는지 */
const corners = (sel: string) =>
  `(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    if (!el) return ['none'];
    const r = el.getBoundingClientRect();
    return [[r.left + 1, r.top + 1], [r.right - 1, r.top + 1], [r.left + 1, r.bottom - 1], [r.right - 1, r.bottom - 1]]
      .map(([x, y]) => { const t = document.elementFromPoint(x, y); return t === el || el.contains(t) ? 'ok' : (t && t.className) || 'none'; });
  })()`;

async function openAdd(page: Page) {
  await page.goto('/assets/items?grp=cash&who=me');
  await page.getByRole('button', { name: /^생활비 통장/ }).click();
  const pick = page.getByRole('dialog', { name: '생활비 통장' });
  await pick.getByRole('button', { name: '늘었어요' }).click();
  const dlg = page.getByRole('dialog', { name: '얼마나 늘었어요?' });
  await expect(dlg).toBeVisible();
  return dlg;
}

test('F-02 파일 시트 2단계: 변경 후 잔액 줄은 칩 아래·키패드 위, 예전 화살표 문구 없음', async ({
  page,
  hasTouch,
}) => {
  test.skip(!hasTouch, '앱 키패드는 터치(좁은 창)에서만');
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const dlg = await openAdd(page);
  // 넣기 전에는 줄 없음
  await expect(dlg.locator('.hg-filesheet__next')).toHaveCount(0);
  await dlg.getByRole('textbox', { name: '얼마나 늘었어요?' }).fill('500000');
  await expect(dlg.getByText('2,000,000원 → 2,500,000원')).toHaveCount(0);
  const next = dlg.locator('.hg-filesheet__next');
  await expect(next.locator('.hg-filesheet__nextlabel')).toHaveText('변경 후 잔액');
  await expect(next.locator('.hg-filesheet__nextvalue')).toHaveText('2,500,000원');
  // 자리: 빠른 금액 칩 아래, 키패드 바로 위(사이는 금액 묶음 간격 16)
  const chips = await box(dlg.locator('.hg-amountin > .hg-quick'));
  const row = await box(next);
  const pad = await box(dlg.locator('.hg-keypad'));
  expect(row.y).toBeGreaterThanOrEqual(chips.y + chips.height);
  expect(pad.y).toBeGreaterThanOrEqual(row.y + row.height);
  expect(pad.y - (row.y + row.height)).toBeLessThanOrEqual(16);
  // 글자: 이름표 13 slate, 값 17/700 ink(강약 기준), 위 얇은 선
  const styles = await next.evaluate((el) => {
    const g = (sel: string) => {
      const n = el.querySelector(sel);
      return n ? getComputedStyle(n) : null;
    };
    const label = g('.hg-filesheet__nextlabel');
    const value = g('.hg-filesheet__nextvalue');
    const root = getComputedStyle(document.documentElement);
    return {
      label: label && `${label.fontSize}/${label.color}`,
      value: value && `${value.fontSize}/${value.fontWeight}/${value.color}`,
      border: getComputedStyle(el).borderTopWidth,
      slate: root.getPropertyValue('--slate').trim(),
      ink: root.getPropertyValue('--ink').trim(),
    };
  });
  const toRgb = (hex: string) => {
    const n = parseInt(hex.replace('#', ''), 16);
    return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
  };
  expect(styles.label).toBe(`13px/${toRgb(styles.slate)}`);
  expect(styles.value).toBe(`17px/700/${toRgb(styles.ink)}`);
  expect(styles.border).toBe('1px');
  // 금액 칸 아래 읽기 줄(“50만 원”)은 붙은 칸의 흰 그림자(아래 16)에 덮이지 않는다: 그림자는 옆 8만
  const help = dlg.locator('.hg-amountin > .hg-amount + .hg-help');
  await expect(help).toHaveText('50만 원');
  const shadow = await dlg
    .locator('.hg-amountin > .hg-amount')
    .evaluate((el) => getComputedStyle(el).boxShadow);
  expect(shadow).not.toContain('0px 16px');
  // 지금 금액보다 많이 빼려 하면 줄 없음(칸 아래 오류만)
  await dlg.getByRole('button', { name: '이전' }).click();
  await page
    .getByRole('dialog', { name: '생활비 통장' })
    .getByRole('button', { name: '줄었어요' })
    .click();
  const sub = page.getByRole('dialog', { name: '얼마나 줄었어요?' });
  await sub.getByRole('textbox', { name: '얼마나 줄었어요?' }).fill('3000000');
  await expect(sub.getByText('지금 금액보다 많아요')).toBeVisible();
  await expect(sub.locator('.hg-filesheet__next')).toHaveCount(0);
  await sub.getByRole('textbox', { name: '얼마나 줄었어요?' }).fill('500000');
  await expect(sub.locator('.hg-filesheet__nextvalue')).toHaveText('1,500,000원');
  await axe(page);
  // SHOTS=1이면 /tmp/shots/asset-amount-sheet.png 캡처(다른 자산 e2e와 같은 자리)
  if (process.env.SHOTS) await page.screenshot({ path: '/tmp/shots/asset-amount-sheet.png' });
});

// 낮은 화면: 375×667·320×640은 스크롤 없이 다 들어간다(시트 안 키 44). 320×568은 시트 최대 높이(90%)가 511이라
// 본문이 약 40 넘쳐 붙은 금액 칸·키패드 사이(칩·변경 후 잔액 줄)만 스크롤한다(AmountInput ‘시트 안 키패드’ 규칙 그대로) —
// 읽기 줄은 늘 보이고, 변경 후 잔액 줄은 끝까지 내리면 다 보인다
for (const vp of [
  { width: 375, height: 667, fits: true },
  { width: 320, height: 640, fits: true },
  { width: 320, height: 568, fits: false },
]) {
  test(`낮은 화면 ${vp.width}×${vp.height}: 읽기 줄·변경 후 잔액 줄·키패드가 서로 가리지 않음`, async ({
    page,
    hasTouch,
  }) => {
    test.skip(!hasTouch, '앱 키패드는 터치(좁은 창)에서만');
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.clock.setFixedTime(NOW);
    const db = await mockOnboarding(page, { now: NOW });
    seed(db);
    const dlg = await openAdd(page);
    await dlg.getByRole('textbox', { name: '얼마나 늘었어요?' }).fill('500000');
    await expect(dlg.locator('.hg-filesheet__nextvalue')).toHaveText('2,500,000원');
    await page.evaluate(() => document.fonts.ready);
    // 읽기 줄 네 귀퉁이가 다른 것(붙은 금액 칸·키패드)에 가리지 않음
    expect(await page.evaluate(corners('.hg-amountin > .hg-amount + .hg-help'))).toEqual([
      'ok',
      'ok',
      'ok',
      'ok',
    ]);
    const body = dlg.locator('.hg-sheet__body');
    const overflow = await body.evaluate((el) => el.scrollHeight - el.clientHeight);
    if (vp.fits) expect(overflow).toBe(0);
    else {
      expect(overflow).toBeGreaterThan(0);
      await body.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    }
    // 변경 후 잔액 줄은 (끝까지 내린 뒤) 네 귀퉁이가 다 보임
    expect(await page.evaluate(corners('.hg-filesheet__next'))).toEqual(['ok', 'ok', 'ok', 'ok']);
    // 키패드 마지막 줄과 아래 ‘이전·저장하기’ 버튼이 화면 안에 있음
    const del = await box(dlg.getByRole('button', { name: '한 글자 지우기' }));
    const save = await box(dlg.getByRole('button', { name: '저장하기' }));
    expect(del.y + del.height).toBeLessThanOrEqual(vp.height);
    expect(save.y + save.height).toBeLessThanOrEqual(vp.height);
  });
}
