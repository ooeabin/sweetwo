import { test, expect } from '@playwright/test';
import { mockOnboarding, seed } from './mocks';

// W-02 로직 수정(2026-11-23 사용자 결정, 구역 2 케이스 점검): 파트너 보기만 화면(상태 글자·금액 숨김·빈 목록 문구),
// 자동 줄만 있는 달의 다 확인 상태, 다 확인 상태에서 새 사이클 안내 숨김, 지난 달 W-02 제목, 관리하는 사람 줄 묶음.
// 서버 쪽(늦은 확인 대기 유지, 합쳐서 수입 두 줄)은 pgTAP `w02_late_keep`, `auto_salary_income`이 맡음.
const NOW = new Date('2026-10-07T10:00:00+09:00');

// 2026-12-02 자동 줄을 없애며 지움: ‘자동 줄만 있는 달…’ 테스트는 전제(자동 줄)가 사라짐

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
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  await expect(page.getByRole('tablist', { name: '보기 고르기' })).toBeVisible();
});
