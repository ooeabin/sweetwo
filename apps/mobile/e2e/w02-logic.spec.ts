import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { mockOnboarding, seed } from './mocks';

// W-02 로직 수정(2026-11-23 사용자 결정, 구역 2 케이스 점검): 파트너 보기만 화면(상태 글자·금액 숨김·빈 목록 문구),
// 자동 줄만 있는 달의 다 확인 상태, 다 확인 상태에서 새 사이클 안내 숨김, 지난 달 W-02 제목, 관리하는 사람 줄 묶음.
// 서버 쪽(늦은 확인 대기 유지, 합쳐서 수입 두 줄)은 pgTAP `w02_late_keep`, `auto_salary_income`이 맡음.
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');

test('자동 줄만 있는 달(손 줄 0개): 자동 줄이 모두 확인돼도 다 확인 상태(축하)가 아니라 평소 목록 + “자동으로 나가는 것뿐이에요”(2026-11-25 사용자 확정, 예전 2026-11-23은 다 확인 상태)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const cur = db.checklists[0] as Record<string, unknown>;
  const lines = cur.pay_check_line as Record<string, unknown>[];
  // 지난 사이클이 있어야 “만들었어요” 안내가 후보가 됨
  db.checklists.push({
    ...cur,
    id: 'prev',
    label: '8월 월급',
    cycle_start: '2026-08-25',
    cycle_end: '2026-09-24',
    pay_check_line: [],
  });
  for (const l of lines)
    Object.assign(l, { auto: true, state: 'checked', checked_at: '2026-09-25T01:00:00Z' });
  await page.goto('/salary');
  await expect(page.getByRole('heading', { name: '이번 달도 계획대로!' })).toHaveCount(0);
  await expect(page.getByText('이번 달은 자동으로 나가는 것뿐이에요')).toBeVisible();
  await expect(page.getByRole('tablist', { name: '보기 고르기' })).toBeVisible();
  await expect(page.getByRole('button', { name: '모두 계획대로 됐어요' })).toHaveCount(0);
  await axe(page);
});

test('자동 줄만 있는 달: 아직 나가는 날 전인 줄이 있으면 다 확인 상태가 아님', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const cur = db.checklists[0] as Record<string, unknown>;
  const lines = cur.pay_check_line as Record<string, unknown>[];
  lines.forEach((l, i) =>
    Object.assign(l, { auto: true, state: i === 0 ? 'wait' : 'checked', auto_due: '2026-10-25' }),
  );
  await page.goto('/salary');
  await expect(page.getByRole('heading', { name: '이번 달도 계획대로!' })).toHaveCount(0);
  await expect(page.locator('.hg-datepill')).toBeVisible();
  await expect(page.getByRole('tablist', { name: '보기 고르기' })).toBeVisible();
});
