import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { chanwoo, emptyV22, type MemDb, mockOnboarding, seed } from './mocks';

// 월급 계획 템플릿(W-01)·이번 달 월급 체크(W-02) 상황별 수정(2026-11-19 사용자 결정, 20 W-01 3·5c번, W-02 2·3·8·9번, W-02a 키패드).
// 찬우 350만 원 25일, 10월 7일. 월급 체크리스트(9월 25일): 저금 청약 44만·내 집 마련 95만, 지출 고정지출 88만·식비(생활비 묶음) 88만·용돈 35만.
const NOW = new Date('2026-10-07T10:00:00+09:00');
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
type Line = Record<string, unknown>;
const linesOf = (db: MemDb, i = 0) => db.checklists[i]?.pay_check_line as Line[];
const mark = (l: Line | undefined, state: string, actual: number | null = null) =>
  l &&
  Object.assign(l, { state, actual, checked_by: chanwoo.id, checked_at: '2026-09-26T01:00:00Z' });

async function open(page: Page) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.v22 = emptyV22();
  return db;
}

// 2026-12-03 ‘W-01 빈 계획 미리보기’: 줄이 하나도 없으면 도넛·범례·문장이 임의 값으로 흐리게(예전에는 아무것도 안 그림)
test('W-01 b: 줄이 하나도 없으면 도넛·범례·문장 없이 금액 + 행동 버튼만(2026-12-04)', async ({
  page,
}) => {
  const db = await open(page);
  for (const s of db.splits) s.split_line = [];
  await page.goto('/salary/plan/current');
  await expect(page.locator('.hg-plansum__amtbtn')).toBeVisible();
  // 2026-11-26 사용자 결정: 저축·투자 0원일 때 “월급을 어떻게 나눌지 정해 보세요”는 없앰
  await expect(page.getByText('월 수입을 어떻게 나눌지 정해 보세요')).toHaveCount(0);
  // 2026-12-04 사용자 결정 “블러 다 빼고”: 줄이 없으면 문장·도넛·범례 없이 금액 + 행동 버튼만
  await expect(page.locator('.hg-preview')).toHaveCount(0);
  await expect(page.locator('.hg-plansum__donut, .hg-plansum__legend')).toHaveCount(0);
  await axe(page);
});

test('W-01 e: 계획이 월 수입보다 많으면 “계획이 월 수입보다 1,500,000원 많아요”(금액만 빨강, 2026-11-26), 줄이 있으면 도넛·범례는 그대로', async ({
  page,
}) => {
  const db = await open(page);
  Object.assign(db.me, { monthly_income: 2_000_000 });
  await page.goto('/salary/plan/current');
  const title = page.locator('.hg-plansum__title');
  await expect(title).toHaveText('계획이 월 수입보다 1,500,000원 많아요');
  await expect(title).not.toHaveClass(/hg-plansum__title--error/);
  await expect(title.locator('.hg-over')).toHaveText('1,500,000원');
  const color = await title.locator('.hg-over').evaluate((el) => getComputedStyle(el).color);
  const rest = await title.evaluate((el) => getComputedStyle(el).color);
  const danger = await page.evaluate(() => {
    const d = document.createElement('i');
    d.style.color = 'var(--danger)';
    document.body.append(d);
    const c = getComputedStyle(d).color;
    d.remove();
    return c;
  });
  expect(color).toBe(danger);
  expect(rest).not.toBe(danger);
  await expect(page.locator('.hg-plansum__donut')).toBeVisible();
  await expect(page.locator('.hg-plansum__legend li')).toHaveCount(3);
  // 2026-11-26 그린 + 세로 목록: 넘치면 미계획 값(금액)만 danger
  const freeVal = page.locator('.hg-plansum__legend li.is-short .hg-plansum__lpct');
  await expect(freeVal).toHaveText('−1,500,000원');
  expect(await freeVal.evaluate((el) => getComputedStyle(el).color)).toBe(danger);
  const savePct = page.locator('.hg-plansum__legend li').first().locator('.hg-plansum__lpct');
  expect(await savePct.evaluate((el) => getComputedStyle(el).color)).not.toBe(danger);
  await axe(page);
});

test('W-01 저축·투자 줄 보조 줄: 2026-12-17 모은 금액까지 없애 메모만 남음', async ({ page }) => {
  const db = await open(page);
  const g = db.goals.find((x) => x.id === 'goal-h');
  if (g) g.memo = '청약 통장';
  await page.goto('/salary/plan#saving');
  const group = page.getByRole('region', { name: '저축·투자', exact: true });
  const house = group.locator('.hg-receipt__row', { hasText: '내 집 마련' });
  await expect(house.locator('.hg-receipt__note')).toHaveText('청약 통장');
  await expect(group).not.toContainText('모은 금액');
  await expect(group).not.toContainText('목표 금액');
});

test('W-02 a: 확인 목록이 비면 날짜·금액·칩·예시 판 대신 빈 상태 문구를 표시', async ({ page }) => {
  const db = await open(page);
  const list = db.checklists[0];
  if (list) list.pay_check_line = [];
  await page.goto('/salary');
  await expect(page.getByText('아직 체크할 항목이 없어요', { exact: true })).toBeVisible();
  await expect(page.locator('.hg-guide__sample')).toHaveCount(0);
  await expect(page.locator('.hg-w02hero__amt, .hg-w02hero__meta')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^전체/ })).toHaveCount(0);
  await axe(page);
});

test('W-02 f: 다 확인하면 큰 금액 아래 완료 한 줄(2026-12-18, 예전 요약 문장은 없앰)', async ({
  page,
}) => {
  const db = await open(page);
  linesOf(db).forEach((l, i) => mark(l, i === 2 ? 'skipped' : 'checked'));
  await page.goto('/salary');
  await expect(page.getByText(/계획 체크 완료!$/)).toBeVisible();
  // 예전 요약 문장은 없앴다(“텍스트가 너무 많음”)
  await expect(page.getByText('4개 확인, 1개 건너뜀')).toHaveCount(0);
  await expect(page.getByRole('tab', { name: /^완료 5$/ })).toBeVisible();
});

test('W-02 탭 숫자(2026-11-23): 건너뜀도 완료 쪽(남음 3, 완료 2), “n개 중 m개 확인” 보조 줄은 없음', async ({
  page,
}) => {
  const db = await open(page);
  mark(linesOf(db)[0], 'checked');
  mark(linesOf(db)[1], 'skipped');
  await page.goto('/salary');
  await expect(page.locator('.hg-w02hero__meta')).toHaveCount(0);
  await expect(page.getByRole('tab', { name: /^완료 2$/ })).toBeVisible();
  await expect(page.getByRole('tab', { name: /^남음 3$/ })).toBeVisible();
});

test('W-02 h: 월 수입날 없는 사람은 같은 모양(제목, 기간 알약, 기간 입금 큰 금액, 월 수입 계획 중, 입금 카드, 저축·투자 목록)', async ({
  page,
}) => {
  const db = await open(page);
  Object.assign(db.me, { payday: null, payday_none: true });
  db.checklists.length = 0;
  if (db.v22)
    db.v22.period = {
      status: 'bar',
      start: '2026-09-20',
      end: '2026-10-19',
      day: 18,
      received: 3_400_000,
      needed: 3_500_000,
      gap_days: null,
    };
  await page.goto('/salary');
  await expect(page.getByRole('heading', { name: '이번 달 수입 체크' })).toBeVisible();
  await expect(page.locator('.hg-datepill')).toHaveText('9월 20일 ~ 10월 19일');
  await expect(page.locator('.hg-w02hero__amt')).toHaveText('3,400,000원');
  await expect(page.locator('.hg-w02hero__meta')).toHaveText('월 수입 계획 3,500,000원 중');
  // 큰 금액은 위 기간 수입이라 카드는 이름표 + 기록 없음 안내 + 버튼만
  const card = page.getByRole('group', { name: '이번 기간 수입' });
  await expect(card).toBeVisible();
  await expect(card.getByRole('button')).toBeVisible();
  await expect(page.getByText('아직 추가한 수입이 없어요')).toHaveCount(0);
  const group = page.getByRole('region', { name: '저축·투자', exact: true });
  await expect(group.locator('.hg-receipt__row', { hasText: '내 집 마련' })).toBeVisible();
  // 막대는 오렌지가 아닌 ink-2
  const fill = await page
    .locator('.hg-w02hero__bar > i')
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  const ink2 = await page.evaluate(() => {
    const d = document.createElement('i');
    d.style.backgroundColor = 'var(--ink-2)';
    document.body.append(d);
    const c = getComputedStyle(d).backgroundColor;
    d.remove();
    return c;
  });
  expect(fill).toBe(ink2);
  await axe(page);
});

// 2026-12-18 사용자 결정 “다른 금액은 화면 넘기지 말고 바텀시트 안에서”: W-02a 전체 화면 키패드 검사는 없앴다
// (시트 안 금액 칸은 w02-plan-link ‘다른 금액으로 했어요’가 덮고, 키패드 규칙은 AmountInput 쪽 스펙이 덮는다)
