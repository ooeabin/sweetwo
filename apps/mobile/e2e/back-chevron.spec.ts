import { test, expect, type Page } from '@playwright/test';
import { mockOnboarding, seed } from './mocks';

// 머리 ‹(2026-12-09 점검): ‹는 **온 곳으로** 가고, 알림·딥링크로 **바로 열렸으면 그 화면의 윗자리**로 간다.
// 앱 안 기록이 없을 때 `nav(-1)`을 그냥 부르면 아무 일도 안 일어나거나(브라우저) 앱이 닫힌다(웹뷰).
// 그래서 모든 ‹는 `shared/back-or.ts` `useBackOr(fallback)`로 모았다.
const NOW = new Date('2026-10-07T10:00:00+09:00');

async function open(page: Page, path: string) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
  await page.goto(path);
  return db;
}

// 주소로 바로 연 화면 → 다 그려졌는지 볼 것 → ‹ → 가야 하는 곳
const CASES: [string, string, (p: Page) => ReturnType<Page['getByText']>, RegExp][] = [
  // 2026-12-28 ‘일정 추가’로 이름이 바뀜(달력에서는 날짜 시트로 넣지만 이 주소는 고치기 길로 남아 있다)
  ['일정 추가', '/calendar/add/a', (p) => p.getByRole('heading', { name: '일정 추가' }), /\/calendar$/],
  // 기본 시드는 자산이 비어 있어 ‘자산 입력하고 순위 보기’가 보이면 다 그려진 것
  [
    '자산 순위',
    '/assets/rank',
    (p) => p.getByRole('button', { name: '자산 입력하고 순위 보기' }),
    /\/assets$/,
  ],
  [
    '빠르게 입력하기',
    '/assets/quick',
    (p) => p.getByRole('heading', { name: '빠르게 입력하기' }),
    /\/assets$/,
  ],
  ['자산 추가', '/assets/new', (p) => p.getByRole('heading', { name: '자산 추가' }), /\/assets$/],
  ['알림', '/notifications', (p) => p.getByText('새 알림이 없어요'), /\/$/],
];

for (const [name, path, ready, to] of CASES) {
  test(`바로 연 ${name}에서 ‹는 윗자리로(앱 밖으로 나가지 않음)`, async ({ page }, info) => {
    test.skip(info.project.name !== 'narrow', '좁은 창 머리');
    await open(page, path);
    // 사람이 그러듯 화면이 다 그려진 뒤에 누른다(뼈대의 ‹는 기록이 없으면 아무 데도 가지 않는다).
    // 뼈대가 사라졌는지로는 모자라다(뼈대 → 뼈대 사이에 잠깐 비는 때가 있다) — 그 화면의 것이 보일 때까지
    await expect(ready(page).first()).toBeVisible();
    const back = page.getByRole('button', { name: '뒤로' }).first();
    await expect(back).toBeVisible();
    await back.click();
    // 입력하다 떠나는 화면은 확인창이 먼저 뜬다(2026-12-04 확인창 기준) — 그만두고 나가는 길로
    const leave = page.getByRole('button', { name: '그만둘게요' });
    if (await leave.isVisible().catch(() => false)) await leave.click();
    await expect(page).toHaveURL(to);
  });
}
