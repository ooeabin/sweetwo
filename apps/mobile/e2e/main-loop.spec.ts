import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { chanwoo, mockOnboarding, mockSaving, newSavingDb, seed, YEBIN } from './mocks';
import { homeTask, homeTaskTexts } from './home-tasks';
import { checkRow } from './w02-row';

// 큰 흐름 한 번(ADR 0009·0011): 찬우·예빈 두 계정이 같은 흉내 표를 나눠 씀. 월급 계획은 늘 둘이 하나(2026-11-30).
// 첫 저금이 있는 찬우(온보딩 끝) → 초대 코드 → 예빈 합류(합류 화면 자체는 join-replan.spec) →
// 찬우 월급날 항목별 확인(공동 확인 목록) → 예빈도 같은 저금을 봄 → 예빈 수입 입력하기 → 연결 해제
// → 찬우에게 내 몫 줄·주인이 나인 저금으로 혼자 계획이 남음(20270112090000 계약 5).
const NOW = new Date('2026-10-07T10:00:00+09:00');
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const YEBIN_PROFILE = {
  id: YEBIN,
  nickname: '예빈',
  side: 'bride',
  employment: 'regular',
  monthly_income: 2_700_000,
  payday: 10,
  payday_last: false,
};

test('찬우·예빈 큰 흐름: 첫 저금 → 초대 → 합류 → 월 수입날 확인 → 같이 보기 → 수입 추가하기 → 해제 뒤 내 것은 남음', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const cCtx = await browser.newContext();
  const c = await cCtx.newPage();
  await c.clock.setFixedTime(NOW);
  const s = newSavingDb();
  const db = await mockOnboarding(c, { now: NOW });
  seed(db);
  Object.assign(db.space ?? {}, { couple_state: 'solo', partner_nickname: null });
  db.partner = null;
  // 해제 뒤 남는지 보려고 ‘내 집 마련’은 찬우 몫(주인 = 찬우)
  Object.assign(db.goals.find((g) => g.id === 'goal-h') ?? {}, { owner_user_id: chanwoo.id });
  await mockSaving(c, db, s, chanwoo.id);

  // 1. 찬우 홈: 초대 띠 → 초대 코드
  await c.goto('/');
  await expect(c.locator('.hg-inchero')).toBeVisible();
  expect(await homeTaskTexts(c)).toContain('같이 모을 사람을 초대해 보세요');
  await (await homeTask(c, '같이 모을 사람을 초대해 보세요')).click();
  await expect(c).toHaveURL(/\/settings\/couple/);
  // 2026-12-07 ADR 0013: 혼자 쓰기(solo)는 S-12에서 ‘새로 초대하기’를 골라 코드를 만든다
  // (합류 전만 ?invite=1로 코드를 바로 띄운다 — 그 상태는 이제 합류 대기 O-70에서만 닿는다)
  await c.getByRole('button', { name: '새로 초대하기' }).click();
  await expect(c.getByRole('button', { name: /초대 코드 K 7 M 2 Q X/ })).toContainText('K7M2QX');
  await axe(c);

  // 2. 예빈 합류(서버 join_space·complete_join 결과): 공동 월급 계획에 예빈 몫 저금 ‘결혼 비용’ 줄
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
  db.partner = { ...YEBIN_PROFILE };
  const inv = db.invites[0];
  if (inv) inv.used_at = '2026-10-07T00:30:00Z';
  const base = db.goals.find((g) => g.id === 'goal-h') as Record<string, unknown>;
  db.goals.push({
    ...base,
    id: 'goal-y',
    name: '결혼 비용',
    priority: 2,
    target_amount: 30_000_000,
    deadline: null,
    start_saved: 5_000_000,
    owner_user_id: YEBIN,
    created_by: YEBIN,
  });
  const joint = db.splits.find((x) => x.id === 'split-1');
  joint?.split_line.push({
    id: 'split-1-y',
    split_id: 'split-1',
    kind: 'saving',
    goal_id: 'goal-y',
    user_id: null,
    name: null,
    amount: 500_000,
    sort: joint.split_line.length,
  });
  const yCtx = await browser.newContext();
  const y = await yCtx.newPage();
  await y.clock.setFixedTime(NOW);
  const ydb = await mockOnboarding(y, { now: NOW });
  Object.assign(ydb, {
    me: {
      ...ydb.me,
      ...YEBIN_PROFILE,
      space_id: 'space-1',
      onboarding_done_at: '2026-10-07T00:40:00Z',
    },
    partner: {
      id: chanwoo.id,
      nickname: '찬우',
      side: 'groom',
      monthly_income: 3_500_000,
      payday: 25,
    },
    space: db.space,
    goals: db.goals,
    splits: db.splits,
    checklists: db.checklists,
  });
  await mockSaving(y, ydb, s, YEBIN);

  // 3. 찬우 월급날 항목별 확인(W-02) → 저금 줄 95만이 모은 금액에
  await c.goto('/salary');
  await expect(c.getByRole('heading', { name: '9월 수입 체크', level: 1 })).toBeVisible();
  // 2026-12-18: ‘전체’ 칩은 항목 이름으로 묶고 그 아래 사람별 줄이라 묶음 안에서 내 줄을 누른다
  await c.getByRole('group', { name: '누구 몫이에요?' }).getByRole('button', { name: '전체' }).click();
  for (const name of ['청약', '내 집 마련', '식비', '공과금', '용돈']) {
    await c.locator('.hg-checkitem', { hasText: name }).getByRole('button').first().click();
    await c.getByRole('dialog').getByRole('button', { name: '계획대로 했어요' }).click();
  }
  await expect(c.locator('.hg-toast')).toContainText('9월 25일 월 수입, 계획대로 됐어요');
  const lines = (db.checklists[0]?.pay_check_line ?? []) as Record<string, unknown>[];
  expect(lines.every((l) => l.state === 'checked')).toBe(true);

  // 4. 예빈도 같은 계획·저금을 봄(공개 단계 없음, 2026-11-30)
  await y.goto('/salary/items/goal-h');
  await expect(y.getByRole('heading', { name: '내 집 마련' })).toBeVisible();
  await axe(y);

  // 5. 예빈이 수입을 추가하고 수입 기록으로 돌아옴
  await y.goto('/salary');
  // 2026-12-18: W-02 수입 줄을 없애 W-20b로 바로 간다
  await y.goto('/salary/money-in/list');
  await y.getByRole('button', { name: /수입 추가하기/ }).click();
  await y.getByLabel('얼마를 받았어요?').fill('1000000');
  await y.getByRole('button', { name: '가족이 보태 줬어요' }).click();
  await y.getByRole('button', { name: '저장하기' }).click();
  await expect(y).toHaveURL(/\/salary\/money-in\/list$/);
  await expect(y.getByText('수입을 추가했어요')).toBeVisible();
  expect(s.moneyIns).toContainEqual(expect.objectContaining({ amount: 1_000_000, kind: 'family' }));

  // 6. 예빈이 연결 해제를 요청 → 찬우 ‘해제할게요’ → 해제 안내(S-12h) → 시작하기 = 홈(내 몫은 남음)
  Object.assign(db.space ?? {}, { couple_state: 'unlink_pending' });
  db.unlinks.push({
    id: 'u1',
    space_id: 'space-1',
    requested_by: YEBIN,
    requested_at: '2026-10-07T01:00:00Z',
    deadline: '2026-10-21',
    ratio: 50,
    plan: [],
    status: 'pending',
    cancelled_at: null,
    confirmed_at: null,
  });
  await c.goto('/settings/couple');
  await c.getByRole('button', { name: '확인하기' }).click();
  await expect(c.getByRole('heading', { name: '연결을 끊을까요?' })).toBeVisible(); // 2026-12-10 제목 줄임
  await c.getByRole('button', { name: '해제할게요' }).click();
  await c.getByRole('alertdialog').getByRole('button', { name: '해제할게요' }).click();
  await expect(c.getByRole('heading', { name: '연결이 해제됐어요' })).toBeVisible();
  // 예빈 몫·‘같이’ 것은 빠지고 내 몫 저금 줄로 혼자 계획이 남음(20270112090000 계약 5, 2026-12-01 용돈 줄 없음)
  expect(db.goals.map((g) => g.id)).toEqual(['goal-h']);
  expect(db.splits.map((x) => x.id)).toEqual(['split-1']);
  expect(
    db.splits[0]?.split_line.map((l) => (l.kind === 'saving' ? String(l.goal_id) : String(l.kind))),
  ).toEqual(expect.arrayContaining(['goal-h']));
  expect(db.splits[0]?.split_line.some((l) => l.goal_id === 'goal-y')).toBe(false);
  expect(db.checklists).toHaveLength(1);
  await axe(c);
  await c.getByRole('button', { name: '시작하기' }).click();
  await expect(c).toHaveURL(/\/$/);
  await expect(c.locator('.hg-inchero')).toBeVisible();
  await expect(c.getByText('결혼 비용')).toHaveCount(0);

  await cCtx.close();
  await yCtx.close();
});
