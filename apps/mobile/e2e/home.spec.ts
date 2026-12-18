import { test, expect, type Page } from '@playwright/test';
import { fillAmount, formQuestion, pickName } from './form';
import { axe as runAxe } from './axe';
import { chanwoo, emptyV22, type MemDb, mockOnboarding, mockRealtime, seed } from './mocks';
import { planSaveNow } from './plan-menu';
import { fakeBridge } from './fake-bridge';
import { events } from './analytics';
import { homeTaskTexts } from './home-tasks';
import { checkRow } from './w02-row';

// 홈 v2.2(19 ‘홈 v2.2’, ADR 0009): H-10 같이 모으기, H-11 이번 달 한 줄(날짜 없는 사람 H-13), H-06 할 일 띠 16순서,
// H-15 월급 상자(이번 달 월급 체크·월급 계획 템플릿, 2026-11-17, 2026-11-18 저축·투자 줄 없앰), H-04 자산 관리(H-12 결혼 준비는 2026-11-26 없앰)·H-08 캘린더 타일.
// 찬우 혼자(예빈 미합류), 각자, 실수령 350만, 월급날 25일.
// 9월 25일 월급 사이클 = 9월 25일 ~ 10월 24일, 월급 전 확인은 10월 22일부터.

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');
const PARTNER = {
  id: 'yebin',
  nickname: '예빈',
  side: 'bride',
  employment: 'regular',
  monthly_income: 2_700_000,
  payday: 10,
  payday_last: false,
  allowance: 270_000,
};

const together = (page: Page) => page.locator('.hg-together');
// 월급 상자(H-15)의 첫 줄 “이번 달 월급 체크”(예전 H-11 한 줄 자리)와 둘째 줄 “월급 계획 템플릿”
// 2026-11-18: 상자 전체가 버튼 하나, 줄은 정보 줄(누르는 줄·꺾쇠 없음)
const salaryBox = (page: Page) => page.locator('.hg-inchero');
const monthLine = (page: Page) => page.locator('.hg-inccard').nth(0);
const planRow = (page: Page) => page.locator('.hg-inccard').nth(1);
// 할 일 띠는 두 칸까지(2026-11-13 UX B M5): 첫 칸
const band = (page: Page) => page.locator('.hg-hubband').first();
const bands = (page: Page) => page.locator('.hg-hubband');

async function open(page: Page, prep?: (db: MemDb) => void, now = NOW, url = '/') {
  await page.clock.setFixedTime(now);
  const db = await mockOnboarding(page, { now });
  seed(db);
  db.v22 = emptyV22();
  prep?.(db);
  await page.goto(url);
  return db;
}
const lines = (db: MemDb, i = 0) =>
  (db.checklists[i]?.pay_check_line ?? []) as Record<string, unknown>[];

test('H-15 월 수입 상자에서 이번 달 수입을 확인하고 H-10은 숨긴다', async ({ page }) => {
  const db = await open(page);
  await expect(page.getByRole('heading', { level: 1, name: '홈' })).toBeAttached();
  // 예전 큰 상자(H-03)·저금 상자(H-02)는 없음
  await expect(page.locator('.hg-hubhero, .hg-hubsave')).toHaveCount(0);
  await expect(together(page)).toHaveCount(0);
  // H-11: 손 줄 5개가 남음. 월급날(9월 25일)이 지났으니 “월급날이에요” 대신 날짜 문장(2026-11-13 UX B M2)
  await expect(monthLine(page)).toContainText('이번 달 체크');
  await expect(monthLine(page)).toContainText('5개 남음');
  // H-06: 월급날 확인할 게 있어 5b 띠 하나(2026-12-07 ADR 0013으로 미합류 초대 띠는 없다 — 둘이 쓰는 중)
  await expect(bands(page)).toHaveCount(1);
  expect(await homeTaskTexts(page)).toEqual(['9월 25일 월 수입, 확인할 항목 5건']);
  // H-15 둘째 줄: 미계획(350만 − 350만), “매달 25일”은 2026-11-23에 지움
  await expect(planRow(page)).toContainText('월 수입 계획 템플릿');
  await expect(planRow(page)).not.toContainText('매달 25일');
  await expect(planRow(page)).toContainText('미계획 0원');
  await expect(planRow(page).locator('.hg-inccard__lead')).toHaveCSS('font-size', '13px');
  const planAmount = planRow(page).locator('.hg-inccard__amount');
  await expect(planAmount).toHaveText('0원');
  await expect(planAmount).toHaveCSS('font-size', '17px');
  await expect(planAmount).toHaveCSS('font-weight', '400');
  // 2026-11-18: 월급 상자는 줄 둘(저축·투자 줄 없앰)
  await expect(page.locator('.hg-inccard')).toHaveCount(2);
  // 결혼했어요라 H-12 없음
  await expect(page.getByText(/결혼 준비 메모/)).toHaveCount(0);
  await axe(page);

  // 2026-12-15 사용자 결정 “프라이머리 버튼을 체크·템플릿 영역 각각 안에”: 카드는 판(버튼 아님)이고
  // ›도 없으며, 누르는 것은 카드 안 주 버튼 하나다
  await expect(page.locator('button.hg-inchero')).toHaveCount(0);
  await expect(page.locator('button.hg-inccard')).toHaveCount(0);
  await expect(page.locator('.hg-inccard')).toHaveCount(2);
  await expect(page.locator('.hg-inchero__title .hg-ico')).toHaveCount(0);
  await expect(page.locator('.hg-inccard__go')).toHaveCount(0);
  await expect(page.getByText('자세히 보기')).toHaveCount(0);
  await expect(monthLine(page)).toHaveAccessibleName('이번 달 체크, 5개 남음');
  await expect(planRow(page)).toHaveAccessibleName('월 수입 계획 템플릿, 미계획 0원');
  const cardCta = (name: string | RegExp) => page.getByRole('button', { name });
  await expect(cardCta('체크하러 가기')).toBeEnabled();
  await expect(cardCta('템플릿 보관함')).toBeVisible();
  // 이번 달 월급 체크 → W-02에서 줄마다 확인
  await cardCta('체크하러 가기').click();
  await expect(page).toHaveURL(/\/salary$/);
  await expect(page.getByRole('heading', { name: '9월 수입 체크', level: 1 })).toBeVisible();
  await expect(page.getByRole('tab', { name: /^남음 5$/ })).toBeVisible();
  await axe(page);
  for (const name of ['청약', '내 집 마련', '식비', '공과금', '용돈']) await checkRow(page, name);
  await expect(page.locator('.hg-toast')).toContainText('9월 25일 월 수입, 계획대로 됐어요');
  expect(lines(db).every((l) => l.state === 'checked')).toBe(true);
  await expect(page.getByRole('button', { name: '모두 계획대로 됐어요' })).toHaveCount(0);
  await page.goto('/');
  await expect(monthLine(page)).toContainText('계획대로 됐어요');
  await expect(together(page)).toHaveCount(0);
});

test('H-15 템플릿이 없으면 월 수입 전체가 미계획 금액이다', async ({ page }) => {
  await open(page, (db) => {
    db.splits.length = 0;
    db.checklists.length = 0;
  });
  await expect(planRow(page)).toHaveAccessibleName('월 수입 계획 템플릿, 미계획 3,500,000원');
  await expect(planRow(page)).toContainText('미계획 3,500,000원');
  await expect(monthLine(page)).toHaveAccessibleName('이번 달 체크, 아직 확인할 항목이 없어요');
  const empty = monthLine(page).getByText('아직 확인할 항목이 없어요', { exact: true });
  await expect(empty).toHaveCSS('font-size', '13px');
  await expect(monthLine(page).getByRole('button', { name: '체크하러 가기' })).toBeDisabled();
});

test('H-15 템플릿이 있어도 확인할 항목이 없으면 체크 버튼은 비활성이다', async ({ page }) => {
  await open(page, (db) => {
    const list = db.checklists[0];
    if (list) list.pay_check_line = [];
  });
  await expect(monthLine(page)).toContainText('아직 확인할 항목이 없어요');
  await expect(monthLine(page).getByRole('button', { name: '체크하러 가기' })).toBeDisabled();
  await expect(planRow(page).getByRole('button', { name: '템플릿 보관함' })).toBeEnabled();
});

test('H-15 첫 템플릿이 비어 있어도 지정된 템플릿의 체크 목록을 열 수 있다', async ({ page }) => {
  await open(page, (db) => {
    db.splits.unshift({
      id: 'inactive-template',
      owner_user_id: null,
      is_active: false,
      split_line: [],
    });
  });
  await expect(monthLine(page)).toContainText('5개 남음');
  await expect(planRow(page)).toContainText('미계획 0원');
  const check = monthLine(page).getByRole('button', { name: '체크하러 가기' });
  await expect(check).toBeEnabled();
  await check.click();
  await expect(page).toHaveURL(/\/salary$/);
  await expect(page.getByRole('tab', { name: /^남음 5$/ })).toBeVisible();
});

test('홈 상자 → 화면: 월 수입 줄마다 W-02·W-01, 캘린더, 자산 관리', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page);
  for (const [click, url] of [
    [() => page.getByRole('button', { name: '체크하러 가기' }).click(), /\/salary$/],
    [() => page.getByRole('button', { name: '템플릿 보관함' }).click(), /\/salary\/plan$/],
    [() => page.getByRole('button', { name: /^캘린더/ }).click(), /\/calendar$/],
    [() => page.getByRole('button', { name: /^자산 관리/ }).click(), /\/assets$/],
  ] as const) {
    await page.goto('/');
    await expect(salaryBox(page)).toBeVisible();
    await click();
    await expect(page).toHaveURL(url);
  }
  // 키보드만으로(2026-12-15: Tab 자리는 카드 안 주 버튼. 카드·머리·상자는 Tab 자리가 아니다)
  await page.goto('/');
  await expect(salaryBox(page)).toBeVisible();
  const checkBtn = page.getByRole('button', { name: '체크하러 가기' });
  const planBtn = page.getByRole('button', { name: '템플릿 보관함' });
  await checkBtn.focus();
  expect(await checkBtn.evaluate((el) => el === document.activeElement)).toBe(true);
  await page.keyboard.press('Tab');
  expect(await planBtn.evaluate((el) => el === document.activeElement)).toBe(true);
  await page.keyboard.press('Shift+Tab');
  expect(await checkBtn.evaluate((el) => el === document.activeElement)).toBe(true);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/salary\/plan$/); // 템플릿 카드 주 버튼 → 월급 템플릿(2026-12-03)
});

test('저금 0개(2026-11-18): 홈에 H-10 없음 → 첫 저금 띠 → W-01 저축·투자 빈 묶음 칩 → W-11 한 화면 → 저장 → W-01 새 줄 강조 → 홈에서는 H-10을 숨김, 결혼 준비 중이어도 H-12 없음', async ({
  page,
}) => {
  await open(page, (db) => {
    db.goals.splice(0);
    const sp = db.splits[0];
    if (sp) sp.split_line = sp.split_line.filter((l) => l.kind !== 'saving');
    const c = db.checklists[0];
    if (c)
      c.pay_check_line = (c.pay_check_line as Record<string, unknown>[]).filter(
        (l) => l.kind !== 'saving',
      );
    Object.assign(db.space ?? {}, { marriage_status: 'engaged', wedding_date: '2027-03-01' });
  });
  // H-10은 그리지 않음(빈 상태 질문·칩·버튼도 홈에서 없어짐)
  await expect(together(page)).toHaveCount(0);
  await expect(page.getByText('무엇을 같이 모을까요?')).toHaveCount(0);
  // 머리 아래가 비지 않음(2026-11-18): 띠, 월급 상자, 반 칸 타일 둘이 그대로 나옴
  await expect(band(page)).toBeVisible();
  await expect(page.locator('.hg-inccard__name')).toHaveText([
    '이번 달 체크',
    '월 수입 계획 템플릿',
  ]);
  // 반 칸 타일 둘(2026-11-26 H-12 결혼 준비 상자는 없앰)
  await expect(page.locator('.hg-hubtile')).toHaveCount(2);
  await expect(page.locator('.hg-hubtile').filter({ hasText: /^자산 관리/ })).toBeVisible();
  await expect(page.locator('.hg-hubtile').filter({ hasText: /^캘린더/ })).toBeVisible();
  // 띠 5b(월급날 확인할 게 있음)는 두 칸에 세지 않음(2026-11-17): 확인 + 첫 저금(7번).
  // 2026-12-07 ADR 0013: 둘이 쓰는 중이라 초대 띠는 없다. 2026-11-16 띠는 하나 “할 일 2개” → 시트
  await expect(bands(page)).toHaveCount(1);
  await expect(band(page).getByRole('button', { name: '할 일 2개' })).toBeVisible();
  // 2026-11-20: 가장 앞선 할 일 문장 + 오른쪽 “+1”
  await expect(band(page)).toContainText(/월 수입, 확인할 항목 \d건/);
  await expect(band(page).locator('.hg-hubband__more')).toHaveText('+1');
  await band(page).click();
  const tl = page.getByRole('dialog', { name: '할 일' });
  await expect(tl).toContainText(/확인할 항목 \d건/);
  // 2026-12-14 UX 라이팅 점검: 무엇이 비었는지 알게 아직 정하지 않은 금액을 띠에 넣는다
  await expect(tl.locator('.hg-listrow').nth(1)).toContainText(
    /아직 정하지 않은 .+, 어디에 사용할지 정해 볼까요\?|월 수입 계획을 세워 볼까요\?/,
  );
  // 2026-12-07 ADR 0013: 둘이 쓰는 중이라 초대 줄은 없다
  await expect(tl.locator('.hg-listrow')).toHaveCount(2);
  await axe(page);
  await page.keyboard.press('Escape');
  // H-12 결혼 준비 상자는 없앰(2026-11-26): 결혼 준비 중이어도 홈에 없음
  await expect(page.getByText(/결혼 준비 메모|\+ 저축·투자 추가/)).toHaveCount(0);
  // 띠 → W-01 저축·투자 묶음 빈 상태
  await band(page).click();
  await page.getByRole('dialog', { name: '할 일' }).locator('.hg-listrow').nth(1).click();
  await expect(page).toHaveURL(/\/salary\/plan\/[^/?#]+\?from=home#saving$/);
  const sec = page.getByRole('region', { name: '저축·투자', exact: true });
  // 2026-11-27 ‘W-01 빈 묶음 A안’: 빈 묶음은 칩 없이 머리 + “+ 저축·투자 추가” 한 줄, 합계 0원은 숨김
  await expect(sec.locator('.hg-plancard__sum')).toHaveCount(0);
  await expect(sec.locator('.hg-chip')).toHaveCount(0);
  await axe(page);
  await sec.getByRole('button', { name: '+ 저축·투자 추가' }).click();
  await expect(page).toHaveURL(/\/salary\/items\/new\?from=split$/);
  // 이름 칩은 W-11 안(19 ‘이름 칩 표’): 2026-12-02 ‘종류만’ — 종류 칩 + ‘직접 정하기’
  const chips = page.getByRole('group', { name: '이름 고르기' });
  for (const c of ['목돈', '적금', '투자', '연금'])
    await expect(chips.getByRole('button', { name: c, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '직접 정하기' })).toBeVisible();
  await expect(chips.getByRole('button', { name: '전세 대출 갚기' })).toHaveCount(0);
  // 무엇을 위해 모으는지는 이름 시트에서(‘신혼집’)
  await pickName(page, '신혼집');
  await expect(formQuestion(page)).toHaveText(
    '신혼집 매달 얼마씩 모을까요?',
  );
  await fillAmount(page, '매달 얼마씩?', 300000);
  await page.getByRole('button', { name: '추가하기' }).click();
  // W-01로 돌아와 새 줄 강조(미리 보기 단계 W-11f는 없앰).
  // 2026-12-16 ‘템플릿 저장 로직’: 아직 초안이라 머리 ‘저장하기’를 눌러야 항목이 생긴다
  await expect(page).toHaveURL(/\/salary\/plan/);
  await expect(page.locator('.hg-receipt__row.is-new')).toContainText('신혼집');
  await planSaveNow(page);
  await page.goto('/');
  await expect(salaryBox(page)).toBeVisible();
  await expect(together(page)).toHaveCount(0);
});

// 2026-12-02 자동 줄을 없애며 지움: ‘첫 월급날 전 … 띠 9번 → W-01d 자동 줄 고르기’ 테스트는 전제가 사라짐

// 2026-12-02 자동 줄을 없애며 지움: ‘자동 줄뿐인 사람…’ 테스트는 전제(자동 줄)가 사라짐

test('지난 달 늦은 확인: 월 수입 상자 첫 줄 “지난달 2개 남음”, W-02 지난 달은 건너뜀만 남아 주 버튼 없음, 건너뜀 줄 시트로 다시 확인', async ({
  page,
}) => {
  const LATE = new Date('2026-10-28T10:00:00+09:00');
  const db = await open(
    page,
    (d) => {
      const prev = d.checklists[0] as Record<string, unknown>;
      // 지난 사이클(9월 25일): 닫을 때 서버가 건너뜀으로 바꾼 손 줄 2개(checked_by 없음) + 사람이 직접 건너뛴 줄 1개
      Object.assign(prev, { state: 'closed' });
      lines(d).forEach((l, i) =>
        Object.assign(
          l,
          i < 2
            ? { state: 'checked', checked_by: chanwoo.id, checked_at: '2026-09-26T01:00:00Z' }
            : i === 2
              ? { state: 'skipped', checked_by: chanwoo.id, checked_at: '2026-10-01T01:00:00Z' }
              : { state: 'skipped', checked_by: null },
        ),
      );
      // 이번 사이클(10월 25일)
      d.checklists.push({
        ...prev,
        id: 'checklist-2',
        label: '10월 월 수입',
        cycle_start: '2026-10-25',
        cycle_end: '2026-11-24',
        state: 'open',
        pay_check_line: lines(d).map((l) => ({
          ...l,
          id: `${String(l.id)}-2`,
          state: 'wait',
          checked_by: null,
          checked_at: null,
        })),
      });
    },
    LATE,
  );
  // 10월 25일(일요일)은 앞당겨 23일로 보임(W-02 제목과 같은 날, 2026-11-13 UX B M2)
  await expect(monthLine(page)).toContainText('5개 남음');
  await expect(monthLine(page)).toContainText('지난달 2개 남음');
  expect(await homeTaskTexts(page)).toContain('10월 23일 월 수입, 확인할 항목 5건');
  await page.goto('/salary?cycle=last');
  await expect(page.getByRole('heading', { name: '9월 수입 체크', level: 1 })).toBeVisible();
  await expect(page.getByText('다음 월 수입날 전까지 언제든 확인할 수 있어요')).toBeVisible();
  await axe(page);
  // 남은(미확인) 손 줄이 없고 서버가 닫은 건너뜀 줄만 남았으면 주 버튼 없음(2026-11-19)
  await expect(page.getByRole('button', { name: '모두 계획대로 됐어요' })).toHaveCount(0);
  const skippedBtns = page.getByRole('button', { name: /건너뜀, 고치기$/ });
  // 사람이 직접 건너뛴 줄 1개는 다시 고칠 수 없는 줄(누를 수 없음), 서버가 닫은 줄 2개만 줄 시트
  await expect(page.locator('.hg-transfer--act.is-skipped')).toHaveCount(3);
  await expect(skippedBtns).toHaveCount(2);
  // 서버가 닫은 건너뜀 줄: 줄 → 줄 시트(계획대로 했어요 / 다른 금액으로 했어요) → 완료로 바뀜
  await skippedBtns.nth(1).click();
  await expect(page.getByRole('button', { name: '다른 금액으로 했어요' })).toBeVisible();
  await page.getByRole('button', { name: '계획대로 했어요', exact: true }).click();
  await expect(skippedBtns).toHaveCount(1);
  const prev = lines(db, 0);
  expect(prev.filter((l) => l.state === 'checked' && l.late)).toHaveLength(1);
  expect(db.v22?.calls.some((c) => c.fn === 'confirm_payday')).toBe(false);
});

test('날짜 없는 사람(H-13): 16일째부터 월 수입 상자 첫 줄에 “3,400,000원 / 3,500,000원”(판정 문장 없음), 월 수입 계획 템플릿 “수입이 들어올 때”, W-02 자리는 기간 막대', async ({
  page,
}) => {
  await open(page, (d) => {
    Object.assign(d.me, { payday: null, payday_none: true });
    d.checklists.length = 0;
    if (d.v22)
      d.v22.period = {
        status: 'bar',
        start: '2026-09-20',
        end: '2026-10-19',
        day: 18,
        received: 3_400_000,
        needed: 3_500_000,
        gap_days: null,
      };
  });
  const line = monthLine(page);
  await expect(line).toContainText('3,400,000원 / 3,500,000원');
  await expect(line).toContainText('수입 / 월 수입 계획');
  await expect(line).not.toContainText('모자라');
  await expect(line).toHaveAccessibleName(
    '이번 달 체크, 3,400,000원 / 3,500,000원 수입 / 월 수입 계획',
  );
  await expect(page.locator('.hg-hubline, .hg-periodbar')).toHaveCount(0);
  await expect(planRow(page)).not.toContainText('수입이 들어올 때');
  await axe(page);
  // 2026-12-15: 카드 주 버튼으로 간다(날짜 없는 사람은 ‘수입 추가하기’)
  await page.getByRole('button', { name: '수입 추가하기' }).click();
  await expect(page).toHaveURL(/\/salary\/money-in$/);
  await page.goto('/salary');
  // 2026-11-19: 같은 개편 모양(기간 알약, 큰 금액, “월급 계획 350만 원 중”) + 중립 막대
  await expect(page.locator('.hg-w02hero__bar')).toBeVisible();
  await expect(page.locator('.hg-w02hero__amt')).toHaveText('3,400,000원');
  // 막대는 오렌지가 아닌 ink-2
  const fill = await page
    .locator('.hg-w02hero__bar > i')
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  const ink2 = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--ink-2').trim(),
  );
  expect(fill).not.toBe('');
  expect(ink2).not.toBe('');
  await expect(page.getByRole('heading', { name: /\d+일 월 수입$/ })).toHaveCount(0);
});

test('날짜 없는 사람: 첫 입금 전 “수입 추가하기”, 빈 날 “마지막 수입 41일 전”', async ({
  page,
}) => {
  const db = await open(page, (d) => {
    Object.assign(d.me, { payday: null, payday_none: true });
    d.checklists.length = 0;
  });
  // 2026-11-26 ‘빈 상태 A안’ 보충: 기간 없음은 줄만 빈 상태 → 줄은 묶음, 이름표 오른쪽 작은 회색 보조 버튼 “수입 입력하기”(→ W-20)
  // 2026-11-26 사용자 결정 ‘홈 상자 안은 작은 보조 버튼’: sm, 보이는 높이 32, 15/700, 줄 높이 56
  // 2026-12-14 히어로 구성: 빈 상태도 카드 값 자리에 다음 행동 글자(작은 보조 버튼은 상자 때 모양)
  // 2026-12-15: 날짜 없는 사람의 카드 주 버튼은 ‘수입 추가하기’(→ W-20)
  const moneyIn = page.getByRole('button', { name: '수입 추가하기' });
  await expect(moneyIn).toBeVisible();
  expect((await moneyIn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(32);
  await axe(page);
  await moneyIn.click();
  await expect(page).toHaveURL(/\/salary\/money-in(\?|$)/);
  await page.goto('/');
  if (db.v22)
    db.v22.period = {
      status: 'gap',
      start: '2026-07-28',
      end: '2026-08-26',
      day: null,
      received: 0,
      needed: 3_500_000,
      gap_days: 41,
    };
  await page.reload();
  await expect(monthLine(page)).toContainText('마지막 수입 41일 전');
});

test('월 수입날 확인 목록 기간(v2.2, W-05 화면은 2026-11-15 없앰): 월 수입 상자 첫 줄 “5개 남음” + 할 일 띠 5b, 누르면 월 수입 탭 W-02', async ({
  page,
}) => {
  const REVIEW = new Date('2026-10-22T10:00:00+09:00');
  // 2026-12-02 자동 줄 없앰: 확인 목록의 모든 줄을 사람이 확인(예전에는 고정지출·공과금을 자동 줄로 두고 셈에서 뺐음)
  const db = await open(page, undefined, REVIEW);
  await expect(monthLine(page)).toContainText('5개 남음');
  expect(await homeTaskTexts(page)).toContain('9월 25일 월 수입, 확인할 항목 5건');
  await page.getByRole('button', { name: '체크하러 가기' }).click();
  await expect(page).toHaveURL(/\/salary$/);
  await axe(page);
  // 2026-12-18 사용자 결정 “‘이번 달은 건너뛸게요’ 기능 자체를 없애자”: 줄 시트에 건너뛰기가 없다
  await page.locator('.hg-transfer__open', { hasText: '청약' }).click();
  await expect(page.getByRole('button', { name: '이번 달은 건너뛸게요' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '계획대로 했어요' })).toBeVisible();
  expect(lines(db).find((l) => l.goal_id === 'goal-e')?.state).toBe('wait');
});

// 2026-12-02 자동 줄을 없애며 지움: 7a ‘은행에서 자동으로 보내요 + 나가는 날’ 테스트는 전제가 사라짐
// (체크리스트에 넣기 끄기는 w01-receipt에서 덮음)

// ---- 맨 위 띠, 오류, 자산, Realtime(2026-11-11 QA 4구간, v2.2에 맞춤) ----

test('H-04 자산 관리 타일: 순자산 값, 순위 배지는 기본 끔(배지 켜기는 assets 쪽 e2e), 공지 띠는 맨 위', async ({
  page,
}) => {
  await open(page, (d) => {
    d.assets.push({
      id: 'a1',
      side: 'asset',
      grp: 'deposit',
      kind: 'deposit',
      name: '공동 예금',
      amount: 30_000_000,
      principal: null,
      owner: 'joint',
      owner_user_id: null,
      visibility: 'all',
      status: 'held',
      deleted_at: null,
    });
    Object.assign(d.me, { rank_month: '2026-10-01', rank_pct: 38, rank_net: 30_000_000 });
    d.notices.push({
      id: 'n2',
      kind: 'maintenance',
      title: '10월 20일 새벽 점검',
      body: '오전 2시부터 4시까지 저장이 안 돼요',
      importance: 'must',
      platforms: ['desktop', 'web'],
    });
  });
  const tile = page.getByRole('button', { name: /^자산 관리/ });
  // 2026-12-01 사용자 결정: 반 칸 타일 값만 짧은 표기(11 공통 6장 예외 표). 화면 읽기 이름은 원 단위 전체
  await expect(tile).toContainText('3,000만 원');
  await expect(tile).toHaveAccessibleName(/30,000,000원/);
  // 2026-12-14 사용자 결정 ‘자산 관리도 배경 맞춰’: 홈에 오렌지 포인트 상자는 없다(흰 상자 셋 + 옅은 그림자)
  await expect(page.locator('.hg-hubtile--point')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^캘린더/ })).not.toHaveClass(/--point/);
  await expect(tile.locator('.hg-hubtile__badge')).toHaveCount(0);
  await expect(page.locator('.hg-body__banner').first()).toContainText('10월 20일 새벽 점검');
  await axe(page);
});

test('알림 메일 반송(14): 홈 상단 띠 → S-11b 알림 이메일', async ({ page }) => {
  const db = await open(page);
  db.mailBounced = true;
  await page.reload();
  await expect(page.getByText('알림 메일이 전달되지 않았어요')).toBeVisible();
  await page.getByRole('button', { name: '확인하기' }).first().click();
  await expect(page).toHaveURL(/\/settings\/me\/email$/);
});

test('맨 위 띠는 하나만(D3): 해제 대기 > 필독 공지 > 메일 반송. 회색 바탕 위 회색 띠는 흰 판(D1)', async ({
  page,
}) => {
  await open(page, (d) => {
    Object.assign(d.space ?? {}, { couple_state: 'unlink_pending', partner_nickname: '예빈' });
    d.partner = PARTNER;
    d.unlinks.push({
      id: 'u1',
      space_id: 'space-1',
      requested_by: 'yebin',
      partner_id: chanwoo.id,
      status: 'pending',
      deadline: '2026-10-20',
      requested_at: '2026-10-06T01:00:00Z',
    });
    d.mailBounced = true;
  });
  const bands = page.locator('.hg-body__banners .hg-banner');
  await expect(page.getByText('예빈님이 연결 해제를 요청했어요')).toBeVisible();
  await expect(bands).toHaveCount(1);
  const bg = (sel: string) =>
    page
      .locator(sel)
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  // 2026-12-14 홈이 흰 바탕이 되며 회색 띠는 바탕과 달라야 보인다(예전에는 상자와 같은 흰 판이었다)
  expect(await bg('.hg-banner--strip')).not.toBe(await bg('.hg-frame'));
  // 할 일 띠 1번(해제 요청)은 맨 위 띠가 대신함(월급날 확인 5b 띠만 남음)
  expect((await homeTaskTexts(page)).join()).not.toContain('연결 해제');
  await axe(page);
});

test('월 수입 상자 오류(S4-01): 확인 목록을 못 불러오면 첫 줄 “잠시 문제가 생겼어요” + 누르면 다시 시도, 월 수입이 0원이어도 ‘월 수입 알려 주기’ 없이 평소 줄', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.v22 = emptyV22();
  let fail = true;
  await page.route('**/rest/v1/pay_checklist*', (r) => {
    if (!fail || r.request().method() !== 'GET') return r.fallback();
    return r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"x"}' });
  });
  await page.goto('/');
  await expect(monthLine(page)).toContainText('잠시 문제가 생겼어요', { timeout: 30_000 });
  await expect(monthLine(page)).toContainText('다시 시도');
  await expect(page.getByText('월 수입 알려 주기')).toHaveCount(0);
  await axe(page);
  fail = false;
  await page.getByRole('button', { name: '다시 시도' }).click();
  await expect(monthLine(page)).toContainText('5개 남음');
  Object.assign(db.me, { monthly_income: 0, payday: null });
  db.splits.length = 0;
  db.checklists.length = 0;
  await page.reload();
  // 2026-12-14 ADR 0014(사용자 지적 “이번 달 수입 체크 홈에 ~월부터, 이게 맞는 개념인가?”):
  await expect(monthLine(page)).toContainText('아직 확인할 항목이 없어요');
  await expect(page.getByText('월 수입 알려 주기')).toHaveCount(0);
  await expect(planRow(page)).toContainText('미계획 0원');
});

// 2026-12-07 ADR 0013: 미합류 상태는 앱 안에 없다. 초대 띠를 보는 사람은 연결을 끊고 혼자 쓰는 사람(solo)이고,
// 새 파트너가 합류하면 띠가 사라진다
test('Realtime(S4-02): 파트너가 합류하면 초대 띠가 사라진다', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const rt = await mockRealtime(page);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.space ?? {}, { couple_state: 'solo', partner_nickname: null });
  await page.goto('/');
  expect(await homeTaskTexts(page)).toContain('같이 모을 사람을 초대해 보세요');
  await expect.poll(() => rt.subscribed('notification')).toBeGreaterThan(0);
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
  db.partner = PARTNER;
  rt.emit('notification', 'INSERT', {
    id: '00000000-0000-4000-8000-000000000301',
    user_id: 'me',
    kind: 'partner_joined',
    title: '예빈님이 합류했어요',
    target: '/',
    read_at: null,
    created_at: '2026-10-07T01:00:00Z',
  });
  await expect(page.getByText('같이 모을 사람을 초대해 보세요')).toHaveCount(0);
  await expect(salaryBox(page)).toBeVisible();
});

test('Realtime(S4-02): 상대가 첫 월 수입 계획을 만들면 홈이 바로 따라 바뀜(2026-12-11 대기 단계 없음)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const rt = await mockRealtime(page);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const splits = [...db.splits];
  db.splits.length = 0;
  db.checklists.length = 0;
  Object.assign(db.space ?? {}, {
    couple_state: 'connected',
    created_by: 'starter',
    partner_nickname: '예빈',
  });
  db.partner = { ...PARTNER, id: 'starter', nickname: '찬우' };
  Object.assign(db.me, { nickname: '예빈', onboarding_step: 'P-06' });
  await page.goto('/');
  // 2026-12-11 대기(P-WAIT) 없앰: 월급 계획이 없어도 홈은 처음부터 평소 홈이고,
  // 상대가 만들면 Realtime으로 월급 상자가 바로 바뀐다(대기 화면에서 넘어오는 단계가 없다)
  await expect(page.getByRole('region', { name: '한눈에 보기' })).toBeVisible();
  const emptyCheck = monthLine(page).getByText('아직 확인할 항목이 없어요', { exact: true });
  await expect(emptyCheck).toBeVisible();
  await expect.poll(() => rt.subscribed('salary_split')).toBeGreaterThan(0);
  db.splits.push(...splits);
  rt.emit('salary_split', 'INSERT', { id: 'split-new', space_id: 'space-1' });
  await expect(emptyCheck).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
});

test('두 계정(찬우·예빈, 합쳐서): 예빈이 같이 쓰는 줄을 확인하면 찬우 홈 H-11에 찬우 몫만 남음', async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const cCtx = await browser.newContext();
  const yCtx = await browser.newContext();
  const c = await cCtx.newPage();
  const y = await yCtx.newPage();
  await c.clock.setFixedTime(NOW);
  await y.clock.setFixedTime(NOW);
  const rt = await mockRealtime(c);
  const db = await mockOnboarding(c, { now: NOW });
  seed(db);
  Object.assign(db.space ?? {}, {
    couple_state: 'connected',
    partner_nickname: '예빈',
    joint_cycle_day: 25,
  });
  db.partner = PARTNER;
  for (const sp of db.splits) sp.owner_user_id = null;
  for (const ch of db.checklists) ch.owner_user_id = null;
  for (const g of db.goals) g.owner_user_id = null;
  // 용돈 줄은 찬우 몫(예빈은 건너뜀, 2026-12-01 용돈 기본 줄 대신 찬우 몫 직접 추가 줄)
  for (const sp of db.splits)
    for (const l of sp.split_line) if (l.name === '용돈') l.user_id = chanwoo.id;
  for (const ch of db.checklists)
    for (const l of ch.pay_check_line as Record<string, unknown>[])
      if (l.name === '용돈') l.user_id = chanwoo.id;
  const ydb = await mockOnboarding(y, { now: NOW });
  Object.assign(ydb, {
    me: {
      ...ydb.me,
      ...PARTNER,
      space_id: 'space-1',
      onboarding_done_at: '2026-10-02T00:00:00Z',
    },
    partner: { id: chanwoo.id, nickname: '찬우', monthly_income: 3_500_000, payday: 25 },
    space: db.space,
    goals: db.goals,
    splits: db.splits,
    checklists: db.checklists,
    v22: db.v22 ?? emptyV22(),
  });
  db.v22 = ydb.v22;
  await c.goto('/');
  await expect(monthLine(c)).toContainText('5개 남음');
  await expect.poll(() => rt.subscribed('pay_check_line')).toBeGreaterThan(0);
  await y.goto('/salary');
  // 2026-12-18: ‘전체’ 칩은 항목 이름으로 묶고 그 아래 사람별 줄이라, 묶음 안에서 내 줄을 누른다
  await y.getByRole('group', { name: '누구 몫이에요?' }).getByRole('button', { name: '전체' }).click();
  for (const name of ['청약', '내 집 마련', '식비', '공과금']) {
    await y.locator('.hg-checkitem', { hasText: name }).getByRole('button').first().click();
    await y.getByRole('dialog').getByRole('button', { name: '계획대로 했어요' }).click();
  }
  // 찬우 몫 용돈 줄은 남음(주인 있는 줄은 주인만, B7)
  const left = (db.checklists[0]?.pay_check_line as Record<string, unknown>[]).filter(
    (l) => l.state === 'wait',
  );
  expect(left.map((l) => l.name)).toEqual(['용돈']);
  rt.emit('pay_check_line', 'UPDATE', { id: 'x', space_id: 'space-1', state: 'checked' });
  await expect(monthLine(c)).toContainText('1개 남음');
  await cCtx.close();
  await yCtx.close();
});

test('홈 화면 위젯(26 v2.2): 홈 값으로 WG-01 대표 저축·투자, WG-04 다가오는 날을 금액 없이 브리지에 넘김', async ({
  page,
}) => {
  await fakeBridge(page, { signedIn: true, pin: null });
  await page.addInitScript(() => localStorage.setItem('sweetwo.pin-asked', '1'));
  await open(page);
  await expect(salaryBox(page)).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { __fb: { widget: unknown[] } }).__fb.widget.length,
      ),
    )
    .toBeGreaterThan(0);
  const last = await page.evaluate(() => {
    const w = (window as unknown as { __fb: { widget: unknown[] } }).__fb.widget;
    return w[w.length - 1] as {
      save: {
        name: string;
        big: string;
        pct: number | null;
        line: string | null;
        to: string;
      } | null;
      next: { name: string; date: string; to: string } | null;
    };
  });
  // 2026-12-17 ‘목표 금액·이미 모은 금액 없애기’: 퍼센트·기한 줄이 없어 이름 + ‘모으는 중’만 전달
  expect(last.save).toMatchObject({
    name: '내 집 마련',
    big: '모으는 중',
    pct: null,
    line: null,
  });
  expect(last.save?.to).toMatch(/^\/salary\/items\//);
  expect(JSON.stringify(last)).not.toMatch(/원/);
});

test('위젯 분석(32 4-7, PR 14): 이 기기에서 처음 본 위젯만 widget_added, 위젯을 누르면 widget_tapped + 그 화면', async ({
  page,
}) => {
  await fakeBridge(page, {
    signedIn: true,
    pin: null,
    widgets: [
      { widget: 'wg01', size: 'medium' },
      { widget: 'wg04', size: 'small' },
    ],
  });
  await page.addInitScript(() => localStorage.setItem('sweetwo.pin-asked', '1'));
  const ev = events(page);
  const added = () => ev.filter((e) => e.name === 'widget_added').map((e) => e.props);
  await open(page);
  await expect.poll(added).toEqual([
    { widget: 'wg01', size: 'medium', amounts_shown: false },
    { widget: 'wg04', size: 'small', amounts_shown: false },
  ]);
  // 다시 열어도 같은 위젯은 다시 보내지 않음
  await page.reload();
  await expect(salaryBox(page)).toBeVisible();
  // WG-04를 눌러 캘린더로(앱이 켜져 있음)
  await page.evaluate(() =>
    (window as unknown as { __fbcb: { navigate: (x: [string, unknown]) => void } }).__fbcb.navigate(
      ['/calendar', { widget: 'wg04', appWasRunning: true }],
    ),
  );
  await expect(page).toHaveURL(/\/calendar/);
  await expect
    .poll(() => ev.find((e) => e.name === 'widget_tapped')?.props)
    .toEqual({ widget: 'wg04', element: 'card', landing_screen: 'Y-04', app_was_running: true });
  expect(added()).toHaveLength(2);
});

test('H-14 이번 달 우리 둘은 홈에서 없앰(2026-11-17): 서버 카드가 있어도 안 그리고 부르지도 않음', async ({
  page,
}) => {
  const asked: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('month_us_card')) asked.push(r.url());
  });
  await open(page, (d) => {
    Object.assign(d.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
    d.partner = { id: 'p-yebin', nickname: '예빈', monthly_income: 2_700_000, payday: 10 };
    if (d.v22)
      d.v22.monthUs = {
        id: '00000000-0000-4000-8000-0000000000c1',
        sent_on: '2026-10-06',
        month_key: '2026-10',
        saved_total: 15_000_000,
        saved_delta: 1_000_000,
        saving_count: 2,
        hidden: false,
        care: [{ name: '어머니 생신', on: '2026-10-20' }],
        care_count: 1,
        allowance: 300_000,
      };
  });
  await expect(salaryBox(page)).toBeVisible();
  await expect(page.getByText('이번 달 우리 둘')).toHaveCount(0);
  expect(asked).toEqual([]);
});

const top = (page: Page, sel: string) =>
  page
    .locator(sel)
    .first()
    .evaluate((el) => el.getBoundingClientRect().top);

test('홈 순서: 월 수입 상자와 자산 관리·캘린더 타일', async ({ page }) => {
  await open(page);
  await expect(salaryBox(page)).toBeVisible();
  const narrow = (page.viewportSize()?.width ?? 1280) < 1100;
  if (narrow) {
    expect(await top(page, '.hg-inchero')).toBeLessThan(await top(page, '.hg-hubtile'));
  }
  await expect(page.locator('.hg-inccard__name')).toHaveText([
    '이번 달 체크',
    '월 수입 계획 템플릿',
  ]);
  await expect(page.locator('.hg-hubtile')).toHaveText([/^자산 관리/, /^캘린더/]);
  await expect(page.locator('.hg-hubline')).toHaveCount(0);
  await axe(page);
});

test('모은 금액이 있어도 홈에서 같이 모으기 영역을 숨긴다', async ({ page }) => {
  await open(page, (d) => {
    Object.assign(d.goals.find((g) => g.id === 'goal-h') ?? {}, { start_saved: 5_000_000 });
  });
  await expect(salaryBox(page)).toBeVisible();
  await expect(together(page)).toHaveCount(0);
  const narrow = (page.viewportSize()?.width ?? 1280) < 1100;
  if (narrow) {
    expect(await top(page, '.hg-inchero')).toBeLessThan(await top(page, '.hg-hubtile'));
  }
  await axe(page);
});
