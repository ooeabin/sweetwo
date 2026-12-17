import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { mockOnboarding, seed } from './mocks';
import { homeTask, homeTaskTexts } from './home-tasks';
import { expectAmount, fillAmount } from './form';
import { planSaveNow } from './plan-menu';

// 월급 탭 다음 개선(20 ‘다음 개선’ 2026-11-09 검토 → round 3에서 만듦). 찬우(시작), 각자.
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');
type Line = { kind: string; state: string; goal_id: string | null };

// W-02 확인은 줄마다 진행한다.

test('W-01 저축·투자 묶음(2026-11-18 옛 W-13 합침): W-02에는 저금 묶음 머리가 없어 주소로 염(2026-11-19), 그만 모은 저금, 홈 월 수입 상자엔 저축·투자 줄 없음', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const base = db.goals.find((g) => g.id === 'goal-h') as Record<string, unknown>;
  db.goals.push({
    ...base,
    id: 'goal-old',
    name: '노트북',
    target_amount: null,
    deadline: null,
    closed_at: '2026-10-02T00:00:00Z',
  });
  await page.goto('/salary');
  await expect(page.getByRole('button', { name: '저축·투자 목록 보기' })).toHaveCount(0);
  await page.goto('/salary/plan?from=checklist#saving');
  await expect(page.getByRole('heading', { name: '기본 템플릿', level: 1 })).toBeVisible();
  const group = page.getByRole('region', { name: '저축·투자', exact: true });
  // 2026-12-17: 줄 화면 읽기 이름은 이름 + 매달 금액뿐(모은 금액·진행 %는 없앰)
  await expect(group.getByRole('button', { name: /^청약 매달/ })).toBeVisible();
  await expect(group.getByRole('button', { name: /^내 집 마련 매달/ })).toBeVisible();
  await expect(group).not.toContainText('모은 금액');
  // 그만 모은 저금은 묶음 맨 끝 접힌 줄
  await expect(page.getByRole('button', { name: /^노트북/ })).toHaveCount(0);
  await group.getByRole('button', { name: '그만 모은 것 1개' }).click();
  await expect(page.getByRole('button', { name: /노트북/ })).toBeVisible();
  await axe(page);
  // 2026-12-04: 줄을 누르면 금액 시트, 시트 안 ‘상세 보기’가 W-10으로(지출 줄과 같은 길)
  await group.getByRole('button', { name: /^청약/ }).click();
  await page.getByRole('button', { name: '상세 보기' }).click();
  await expect(page.getByRole('heading', { name: '청약' })).toBeVisible();
  await page.goBack();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '+ 저축·투자 추가', exact: true }).click();
  await expect(page).toHaveURL(/\/salary\/items\/new\?from=split$/);

  // 2026-11-18 홈 월급 상자는 줄 둘(저축·투자 줄 없앰)
  await page.goto('/');
  await expect(page.locator('.hg-inccard')).toHaveCount(2);
  await expect(page.getByRole('button', { name: /^저축·투자, / })).toHaveCount(0);
});

test('W-10 매달 금액: 상세 화면 칸 → ‘확인’으로 초안 → W-01 ‘저장하기’, 고친 채 ‹면 확인창(2026-12-16)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const amountOf = () => db.splits[0]?.split_line.find((l) => l.goal_id === 'goal-h')?.amount;
  await page.goto('/salary/items/goal-h');
  // 매달 금액은 상세 화면 칸(가리키는 화면은 칸에 바로, 터치는 누르면 키패드 시트) — W-10a로 가지 않음
  await expectAmount(page, '매달 얼마씩?', '950,000');
  await fillAmount(page, '매달 얼마씩?', 800_000);
  // 2026-12-16 사용자 결정: 상세에서는 서버로 가지 않는다
  expect(amountOf()).toBe(950_000);
  // 고친 채 ‹면 “그만둘까요?” → ‘그만둘게요’면 버리고 나감
  await page.getByRole('button', { name: /^뒤로/ }).click();
  await page
    .getByRole('alertdialog', { name: '그만둘까요?' })
    .getByRole('button', { name: '그만둘게요' })
    .click();
  await page.goto('/salary/items/goal-h');
  await expectAmount(page, '매달 얼마씩?', '950,000');
  await fillAmount(page, '매달 얼마씩?', 800_000);
  // ‘확인’ → 그 템플릿(W-01) 초안에 담기고 W-01 ‘저장하기’에서 서버로
  await page.getByRole('button', { name: '확인', exact: true }).click();
  await expect(page).toHaveURL(/\/salary\/plan\//);
  expect(amountOf()).toBe(950_000);
  await planSaveNow(page);
  await expect.poll(amountOf).toBe(800_000);
  // 다른 줄은 그대로
  expect(db.splits[0]?.split_line.map((l) => l.amount)).toEqual([
    440_000, 800_000, 880_000, 880_000, 350_000,
  ]);
  // 2026-12-04 사용자 결정: 값 수정은 되돌리기 없이 그냥 저장
  await expect(page.getByRole('button', { name: '되돌리기' })).toHaveCount(0);
});
// W-12a 선택지·‘목표 금액을 새로 정할게요’ 검사는 2026-12-17 사용자 결정
// ‘목표 금액·이미 모은 금액 없애기’로 그 화면과 함께 없앰

test('홈 H-06 띠 7번 ‘첫 저금’(첫 30일)은 초대보다 먼저(초대는 맨 끝), 홈 순위 줄 없음(2026-11-11 H-04 타일 배지로)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 내 저금이 없음(첫 주: 온보딩 10월 1일, 오늘 10월 7일)
  db.goals.length = 0;
  for (const sp of db.splits) sp.split_line = sp.split_line.filter((l) => l.kind !== 'saving');
  for (const c of db.checklists)
    c.pay_check_line = (c.pay_check_line as unknown as Line[]).filter(
      (l) => l.kind !== 'saving',
    ) as never;
  await page.goto('/');
  // 첫 저금이 먼저, 초대는 다른 할 일이 없을 때만(2026-11-11 띠 닫기 없음)
  await expect(page.getByText('같이 모을 사람을 초대해 보세요')).toHaveCount(0);
  await expect(page.locator('.hg-hubband').getByRole('button', { name: '닫기' })).toHaveCount(0);
  // 홈에는 순위 줄이 없음(2026-11-11), 순위를 본 적이 없으면 자산 관리 타일 배지도 없음
  await expect(page.getByRole('button', { name: /상위 몇 %/ })).toHaveCount(0);
  await expect(page.locator('.hg-hubtile__badge')).toHaveCount(0);
  // 띠가 하나면 그 띠, 둘이면 “할 일 2개” 시트 줄(19 ‘띠 하나로 묶기’, 2026-11-16)
  // 2026-12-14 UX 라이팅 점검: “아직 정하지 않은 {금액}, 어디에 사용할지 정해 볼까요?”
  expect((await homeTaskTexts(page)).join(' ')).toMatch(/아직 정하지 않은 .+, 어디에 사용할지 정해 볼까요\?|월 수입 계획을 세워 볼까요\?/);
  await axe(page);
  // 체크해도 홈에 순위 줄은 없음
  await page.goto('/salary');
  await page.locator('.hg-transfer__open').first().click();
  await page.getByRole('dialog').getByRole('button', { name: '계획대로 했어요' }).click();
  await page.goto('/');
  await expect(page.getByRole('button', { name: /상위 몇 %/ })).toHaveCount(0);
  await (await homeTask(page, /아직 정하지 않은 .+, 어디에 사용할지 정해 볼까요\?|월 수입 계획을 세워 볼까요\?/)).click();
  await expect(page).toHaveURL(/\/salary\/plan\/[^/?#]+\?from=home#saving$/);
  // 2026-11-18: 홈 빈 상태 대신 W-01 저축·투자 묶음 빈 상태로(2026-11-27 A안: 칩 없이 추가 줄)
  await expect(
    page
      .getByRole('region', { name: '저축·투자', exact: true })
      .getByRole('button', { name: '+ 저축·투자 추가' }),
  ).toBeVisible();
  // 첫 30일이 끝나면(2026-11-13 v2.2 띠 7번) 사라지고 초대 띠(맨 끝).
  // 2026-12-07 ADR 0013: 초대 띠를 보는 사람은 연결을 끊고 혼자 쓰는 사람(solo)이다
  db.me.onboarding_done_at = '2026-09-01T01:00:00Z';
  Object.assign(db.space ?? {}, { couple_state: 'solo', partner_nickname: null });
  await page.goto('/');
  await expect(page.getByText(/아직 정하지 않은 .+, 어디에 사용할지 정해 볼까요\?|월 수입 계획을 세워 볼까요\?/)).toHaveCount(0);
  expect(await homeTaskTexts(page)).toContain('같이 모을 사람을 초대해 보세요');
});
