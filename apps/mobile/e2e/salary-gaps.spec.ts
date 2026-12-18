import { test, expect, type Page } from '@playwright/test';
import { planItems } from './plan-menu';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding, seed } from './mocks';

// W-01·W-02 빠진 것(20): 지난 달 보기(‹ ›, 읽기 전용), 상대가 월급 계획을 바꾼 안내, 파트너 탭(보기만, 2026-11-09),
// 수입 줄 → 설정 내 월급, 직접 추가 줄 이름 바꾸기, 연결 해제 대기면 보기만. 찬우(시작), 예빈(합류), 각자.
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');

/** 예빈 합류: 예빈 월급 계획(내 집 마련 + 예빈 카메라(예빈 저금) + 생활비) */
function joinYebin(db: MemDb) {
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
  const base = db.goals.find((g) => g.id === 'goal-h') as Record<string, unknown>;
  db.goals.push({
    ...base,
    id: 'goal-y',
    name: '예빈 카메라',
    template: 'hobby',
    priority: 1,
    owner_user_id: 'yebin',
    visibility: 'all',
    target_amount: 2_000_000,
  });
  db.splits.push({
    id: 'split-y',
    owner_user_id: 'yebin',
    split_line: [
      {
        id: 'y1',
        split_id: 'split-y',
        kind: 'saving',
        goal_id: 'goal-h',
        user_id: null,
        name: null,
        amount: 500_000,
        sort: 0,
      },
      {
        id: 'y2',
        split_id: 'split-y',
        kind: 'saving',
        goal_id: 'goal-y',
        user_id: null,
        name: null,
        amount: 300_000,
        sort: 1,
      },
      {
        id: 'y3',
        split_id: 'split-y',
        kind: 'living',
        goal_id: null,
        user_id: null,
        name: null,
        amount: 680_000,
        sort: 2,
      },
    ],
  });
}

test('W-02 지난 달 보기(날짜 알약 시트)와 상대가 월 수입 계획을 바꾼 안내', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  joinYebin(db);
  const cur = db.checklists[0] as Record<string, unknown>;
  db.checklists.push({
    ...cur,
    id: 'checklist-0',
    label: '8월 월 수입',
    cycle_start: '2026-08-25',
    cycle_end: '2026-09-24',
    state: 'done',
    pay_check_line: (cur.pay_check_line as Record<string, unknown>[]).map((l) => ({
      ...l,
      id: `${String(l.id)}-8`,
      state: 'checked',
      checked_by: 'yebin',
      checked_at: '2026-08-26T01:00:00Z',
    })),
  });
  Object.assign(db.splits[0] ?? {}, { updated_by: 'yebin', updated_at: '2026-10-01T03:00:00Z' });
  await page.goto('/salary');
  await expect(page.getByRole('heading', { name: '9월 수입 체크', level: 1 })).toBeVisible();
  await expect(
    page.getByText('예빈님이 월 수입 계획을 바꿔서 확인 안 한 항목을 다시 계산했어요'),
  ).toBeVisible();
  await axe(page);
  // 지난 달이 있어 새 사이클 한 줄도 있음(2026-11-09): 안내마다 ×
  await page
    .locator('.hg-row', { hasText: '예빈님이 월 수입 계획을 바꿔서' })
    .getByRole('button', { name: '닫기' })
    .click();
  await expect(page.getByText('예빈님이 월 수입 계획을 바꿔서')).toHaveCount(0);
  // 알약 시트로 지난 달(2026-11-19 ‹ › 대신): 읽기 전용, 줄 시트 없음
  await page.getByRole('button', { name: '월 수입날 고르기' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '8월 25일 월 수입' }).click();
  await expect(page.getByRole('heading', { name: '8월 수입 체크', level: 1 })).toBeVisible();
  await page.getByRole('group', { name: '누구 몫이에요?' }).getByRole('button', { name: '전체' }).click();
  await expect(page.getByRole('heading', { name: '이번 달도 계획대로!' })).toHaveCount(0);
  await expect(page.locator('.hg-transfer').first()).toBeVisible();
  await expect(page.locator('.hg-transfer__dot.is-on')).toHaveCount(0);
  await expect(page.locator('.hg-transfer__open .hg-transfer__trail .hg-ico')).toHaveCount(0);
  await page.getByRole('button', { name: '월 수입날 고르기' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '9월 25일 월 수입' }).click();
  await expect(page.getByRole('heading', { name: '9월 수입 체크', level: 1 })).toBeVisible();
});

test('W-01 연결 해제 대기 중이면 보기만', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  joinYebin(db);
  Object.assign(db.space ?? {}, { couple_state: 'unlink_pending' });
  await page.goto('/salary/split');
  await expect(page).toHaveURL(/\/salary\/plan\/[^/?#]+$/);
  await expect(
    page.getByText('연결 해제를 기다리는 동안에는 월 수입 계획을 고칠 수 없어요'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /^공과금/ })).toHaveCount(0);
  for (const n of ['+ 지출 추가', '+ 저축·투자 추가'])
    await expect(page.getByRole('button', { name: n, exact: true })).toHaveCount(0);
  const items = await planItems(page);
  for (const n of ['순서 바꾸기']) expect(items).not.toContain(n);
});
