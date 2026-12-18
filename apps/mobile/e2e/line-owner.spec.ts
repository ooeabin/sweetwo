import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { fillAmount, formQuestion, pickName } from './form';
import { chanwoo, mockOnboarding, seed, type MemDb } from './mocks';
import { planSaveNow } from './plan-menu';

// 줄 주인 ‘누구 몫’(20 ‘월 수입 탭 v3’ 줄 주인 1~7번, 2026-11-30 ADR 0011): {내 닉네임} / {상대 닉네임} / 같이(2026-12-16 순서·처음 값 본인)
// (2026-12-01 사용자 결정으로 ‘나’ → 내 닉네임, 2026-12-07 ADR 0013으로 ‘반반’ → ‘같이’).
// 꼬리표, 남의 몫 줄 자물쇠 + Toast, W-02 남의 몫 손 줄 보기만, W-01d·W-01e·W-11 고르기, 미합류면 숨김
const NOW = new Date('2026-10-07T10:00:00+09:00');
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};

type Row = {
  name?: string | null;
  goal_id?: string | null;
  user_id?: string | null;
  amount?: number;
  /** ‘같이’ 줄의 시작한 사람 몫(2026-12-07 ADR 0013, 서버 split_line.starter_amount) */
  starter_amount?: number;
};

/** 예빈 합류(공동 계획 하나): 공과금 = 예빈 몫, 식비 = 내 몫, 내 집 마련 = 예빈 몫 저금 */
async function open(page: Page, connected = true) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.me, { monthly_income: 5_000_000 });
  if (!connected) return db;
  Object.assign(db.space ?? {}, {
    couple_state: 'connected',
    partner_nickname: '예빈',
    joint_cycle_day: 25,
  });
  db.partner = {
    id: 'yebin',
    nickname: '예빈',
    side: 'bride',
    employment: 'regular',
    monthly_income: 3_000_000,
    payday: 10,
    payday_last: false,
    allowance: 0,
  };
  const owners: Record<string, string> = { 공과금: 'yebin', 식비: chanwoo.id };
  const mark = (l: Row) => {
    if (l.name && owners[l.name]) l.user_id = owners[l.name];
    if (l.goal_id === 'goal-h') l.user_id = 'yebin';
  };
  for (const sp of db.splits) for (const l of sp.split_line as Row[]) mark(l);
  for (const c of db.checklists) for (const l of c.pay_check_line as Row[]) mark(l);
  const g = db.goals.find((x) => x.id === 'goal-h');
  if (g) g.owner_user_id = 'yebin';
  return db;
}
const lineOf = (db: MemDb, name: string) =>
  (db.splits[0]?.split_line as Row[]).find((l) => l.name === name);

test('W-01 꼬리표(표시만), 남의 몫 줄도 열어 고침, 지출 상세에서 누구 몫 바꾸기', async ({
  page,
}) => {
  const db = await open(page);
  await page.goto('/salary/plan/current');
  const spend = page.getByRole('region', { name: '지출', exact: true });
  // 꼬리표: 내 몫 “찬우”(내 닉네임, 2026-12-01 예전 “나”), 예빈 몫 “예빈”, ‘같이’ 줄은 없음. ADR 0015: 표시일 뿐
  await expect(spend.getByRole('button', { name: /^찬우 몫, 식비/ })).toBeVisible();
  await expect(spend.locator('.hg-receipt__owner', { hasText: '찬우' })).toHaveCount(1);
  await expect(page.locator('.hg-receipt__owner', { hasText: '예빈' })).toHaveCount(2);
  await axe(page);
  // ADR 0015: 남의 몫 줄도 누르면 시트가 열려 금액을 고친다(자물쇠·Toast 없음)
  await spend.getByRole('button', { name: /^예빈 몫, 공과금/ }).click();
  const partnerSheet = page.getByRole('dialog', { name: '공과금 금액' });
  // 주인 있는 줄은 금액 칸 이름이 그 주인(‘같이’ 줄 두 칸과 같은 모양). 고칠 수 있다(ADR 0015)
  await expect(partnerSheet.getByRole('textbox', { name: '예빈', exact: true })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(partnerSheet).toBeHidden();
  // 내 몫 줄 시트에서 상세로 이동해 ‘찬우’를 ‘같이’로 바꿈
  await spend.getByRole('button', { name: /^찬우 몫, 식비/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '상세 보기' }).click();
  const who = page.getByRole('radiogroup', { name: '누구 몫이에요?' });
  await expect(who.getByRole('radio', { name: '찬우' })).toHaveAttribute('aria-checked', 'true');
  await expect(who.getByRole('radio', { name: '예빈' })).toBeVisible();
  await who.getByRole('radio', { name: '같이' }).click();
  await expect(who.getByRole('radio', { name: '같이' })).toHaveAttribute('aria-checked', 'true');
  // 2026-12-16 사용자 결정: 고친 채 ‹면 “그만둘까요?” — ‘이어서 쓸게요’면 머문다
  await page.getByRole('button', { name: /^뒤로/ }).click();
  await page
    .getByRole('alertdialog', { name: '그만둘까요?' })
    .getByRole('button', { name: '이어서 쓸게요' })
    .click();
  await expect(who.getByRole('radio', { name: '같이' })).toHaveAttribute('aria-checked', 'true');
  // ‘확인’으로 초안에 담고 W-01로, 서버 저장은 W-01 ‘저장하기’
  await page.getByRole('button', { name: '확인', exact: true }).click();
  await expect(spend.getByRole('button', { name: /^식비/ })).toBeVisible();
  expect(lineOf(db, '식비')?.user_id).toBe(chanwoo.id);
  await planSaveNow(page);
  await expect.poll(() => lineOf(db, '식비')?.user_id).toBeNull();
  // 2026-12-04 사용자 결정: 값 수정은 되돌리기 없이 그냥 저장
  await expect(page.getByRole('button', { name: '되돌리기' })).toHaveCount(0);
});

// 2026-12-07 ADR 0013 결정 4·5: 연결된 두 사람의 ‘같이’ 줄은 금액 칸이 둘(내 몫 위·상대 몫 아래)이고,
// 줄에는 오른쪽 금액 바로 아래 사람별 금액 한 줄이 붙는다(시작한 사람 먼저, 원 단위 전체).
// 시드의 ‘용돈’ 35만은 주인이 없는 ‘같이’ 줄이고 시작한 사람은 찬우(space.created_by)
test('W-01 ‘같이’ 줄: 금액 칸 둘 + 줄에 사람별 금액, 사람별 몫만 바꿔도 저장', async ({ page }) => {
  const db = await open(page);
  await page.goto('/salary/plan/current');
  const spend = page.getByRole('region', { name: '지출', exact: true });
  const row = () => spend.getByRole('button', { name: /^용돈/ });
  // 따로 정하지 않은 ‘같이’ 줄은 반반(서버 기본값과 같음)
  await expect(row()).toContainText('찬우 175,000원 / 예빈 175,000원');
  // 주인 있는 줄에는 사람별 금액 줄이 없음(식비 = 찬우 몫)
  await expect(spend.getByRole('button', { name: /^찬우 몫, 식비/ })).not.toContainText('/');
  await row().click();
  const sheet = page.getByRole('dialog', { name: '용돈 금액' });
  await expect(sheet.getByRole('textbox', { name: '찬우', exact: true })).toHaveValue('175,000');
  await expect(sheet.getByRole('textbox', { name: '예빈', exact: true })).toHaveValue('175,000');
  await axe(page);
  // 총액은 그대로 두고 3 : 2로. 각 칸은 1만 원 단위가 아니어도 되고 총액만 1만 원 단위
  await sheet.getByRole('textbox', { name: '찬우', exact: true }).fill('200000');
  await sheet.getByRole('textbox', { name: '예빈', exact: true }).fill('150000');
  await sheet.getByRole('button', { name: '확인' }).click();
  // 2026-12-16: 사람별 몫도 초안 → 저장
  await expect(row()).toContainText('찬우 200,000원 / 예빈 150,000원');
  await planSaveNow(page);
  await expect.poll(() => lineOf(db, '용돈')?.starter_amount).toBe(200_000);
  expect(lineOf(db, '용돈')?.amount).toBe(350_000);
  // 주인 있는 줄은 칸 하나, 칸 위 이름표는 그 사람 이름(2026-12-17)
  await spend.getByRole('button', { name: /^찬우 몫, 식비/ }).click();
  const one = page.getByRole('dialog', { name: '식비 금액' });
  await expect(one.getByRole('textbox', { name: '찬우', exact: true })).toBeVisible();
  await expect(one.getByText('찬우', { exact: true })).toBeVisible();
  await expect(one.getByRole('textbox', { name: '예빈', exact: true })).toHaveCount(0);
});

test('W-01d 지출 상세: ‘같이’ 줄은 금액 칸 둘, 한 칸만 고쳐도 총액·사람별 몫이 같이 저장', async ({
  page,
}) => {
  const db = await open(page);
  // 2026-12-16: 만든 날·만든 사람(split_line.created_at·created_by). 값이 없는 예전 줄은 묶음을 숨김
  Object.assign(lineOf(db, '용돈') ?? {}, {
    created_at: '2026-10-01T03:00:00Z',
    created_by: 'yebin',
  });
  await page.goto('/salary/plan/current');
  await page.getByRole('region', { name: '지출', exact: true }).getByRole('button', { name: /^찬우 몫, 식비/ }).click();
  await page.getByRole('button', { name: '상세 보기' }).click();
  await expect(page.getByRole('region', { name: '정보' })).toHaveCount(0);
  await page.getByRole('button', { name: /^뒤로/ }).click();
  await page.getByRole('region', { name: '지출', exact: true }).getByRole('button', { name: /^용돈/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '상세 보기' }).click();
  await expect(page).toHaveURL(/\/salary\/lines\//);
  await expect(page.getByText('찬우', { exact: true }).first()).toBeVisible();
  // 2026-12-17: 만든 사람 + 괄호 안 짧은 날짜 한 줄(프로필 사진 없음)
  const info = page.getByRole('region', { name: '정보' });
  await expect(info.locator('.hg-fdinfo')).toHaveCount(1);
  await expect(info).toContainText('예빈 (10/1)');
  // 내 몫만 17.5만 → 18.5만(총액 36만, 1만 원 단위). 2026-12-16: ‘확인’으로 초안에 담고 W-01에서 저장
  await fillAmount(page, '찬우', 185000);
  await page.getByRole('button', { name: '확인', exact: true }).click();
  await planSaveNow(page);
  await expect.poll(() => lineOf(db, '용돈')?.amount).toBe(360_000);
  expect(lineOf(db, '용돈')?.starter_amount).toBe(185_000);
});

test('W-10 저축·투자 상세에서 누구 몫 고르기 → ‘확인’ → W-01 ‘저장하기’에서 항목 주인 바뀜(2026-12-16)', async ({
  page,
}) => {
  const db = await open(page);
  await page.goto('/salary/plan/current');
  await page
    .getByRole('region', { name: '저축·투자', exact: true })
    .getByRole('button', { name: /^청약/ })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: '상세 보기' }).click();
  const who = page.getByRole('radiogroup', { name: '누구 몫이에요?' });
  await expect(who.getByRole('radio', { name: '같이' })).toHaveAttribute('aria-checked', 'true');
  // ‘같이’면 내 몫·상대 몫 두 칸(W-01d와 같음), 사람을 고르면 한 칸.
  // 터치 화면은 총액 버튼 하나(“찬우, 440,000원”)이고 두 칸은 그 버튼이 여는 키패드 시트 안에 있다
  const touch = (await page.getByRole('button', { name: /^찬우, / }).count()) > 0;
  const fields = async (check: () => Promise<void>) => {
    if (!touch) return check();
    await page.getByRole('button', { name: /^찬우, / }).click();
    await check();
    await page.getByRole('dialog').getByRole('button', { name: '확인', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  await fields(async () => {
    await expect(page.getByRole('textbox', { name: '찬우', exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: '예빈', exact: true })).toBeVisible();
  });
  await who.getByRole('radio', { name: '찬우' }).click();
  await fields(async () => {
    await expect(page.getByRole('textbox', { name: '찬우', exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: '예빈', exact: true })).toHaveCount(0);
  });
  await page.getByRole('button', { name: '확인', exact: true }).click();
  await expect(page).toHaveURL(/\/salary\/plan\//);
  expect(db.goals.find((g) => g.id === 'goal-e')?.owner_user_id ?? null).toBeNull();
  await planSaveNow(page);
  await expect
    .poll(() => db.goals.find((g) => g.id === 'goal-e')?.owner_user_id)
    .toBe(chanwoo.id);
});

test('W-01e 지출 추가에서 누구 몫 고르기', async ({ page }) => {
  const db = await open(page);
  await page.goto('/salary/plan/current');
  await page.getByRole('button', { name: '+ 지출 추가' }).click();
  await expect(page.getByRole('heading', { name: '지출 추가', level: 1 })).toBeVisible();
  await pickName(page, '운동');
  await fillAmount(page, '매달 얼마씩?', 100000);
  const who = page.getByRole('radiogroup', { name: '누구 몫이에요?' });
  // 2026-12-16 사용자 결정: 본인 / 파트너 / 같이 순서, 처음 값은 본인
  await expect(who.getByRole('radio')).toHaveText(['찬우', '예빈', '같이']);
  await expect(who.getByRole('radio', { name: '찬우' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: '추가하기' }).click();
  // 2026-12-16: 추가도 초안 → 저장
  await expect(page.getByRole('button', { name: /^찬우 몫, 운동/ })).toBeVisible();
  await planSaveNow(page);
  await expect.poll(() => lineOf(db, '운동')?.user_id).toBe(chanwoo.id);
});

test('미합류: W-01 시트·W-11에 누구 몫 고르기 없음', async ({ page }) => {
  await open(page, false);
  await page.goto('/salary/plan/current');
  await page.getByRole('button', { name: /^식비/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: '누구 몫이에요?' })).toHaveCount(0);
  await page.goto('/salary/items/new');
  await page.getByRole('button', { name: '적금', exact: true }).click();
  await expect(formQuestion(page)).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: '누구 몫이에요?' })).toHaveCount(0);
});

test('W-11 저축·투자 추가에서 누구 몫 = 예빈', async ({ page }) => {
  const db = await open(page);
  await page.goto('/salary/items/new');
  await page.getByRole('button', { name: '적금', exact: true }).click();
  await fillAmount(page, '매달 얼마씩?', 100000);
  await page
    .getByRole('radiogroup', { name: '누구 몫이에요?' })
    .getByRole('radio', { name: '예빈' })
    .click();
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page).toHaveURL(/\/salary\/plan/);
  await expect.poll(() => db.goals.find((g) => g.name === '적금')?.owner_user_id).toBe('yebin');
});

test('W-02 파트너 칩의 손 줄은 보기만, 상태 탭은 고른 사람의 줄을 셈', async ({ page }) => {
  await open(page);
  await page.goto('/salary');
  const owners = page.getByRole('group', { name: '누구 몫이에요?' });
  await expect(page.getByRole('tab', { name: '전체 1' })).toBeVisible();
  await owners.getByRole('button', { name: '예빈' }).click();
  await expect(page.getByRole('tab', { name: '전체 2' })).toBeVisible();
  const view = page.locator('.hg-transfer.is-view');
  await expect(view).toHaveCount(2);
  // 2026-12-18 사용자 결정 “‘대기’ 문구는 빼자”: 아직 안 한 보기만 줄에는 상태 글자가 없다
  await expect(view.first()).not.toContainText('대기');
  await axe(page);
});
