import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

// 2026-11-15 3차 검토: 주 버튼 글자는 진한 글자(on-accent-app-text, 오렌지 위 6.5:1)라 예외에서 뺌(예전 흰 글자 2.7:1).
// 달성 배지의 color-contrast만 예외로 빼고, 나머지 규칙은 그대로 검사함.
const BRAND_FILL = /hg-badge--achieved/;

// 2026-11-09 브랜드 색 규칙(오렌지 하나): 흰 바탕 위 오렌지 글자(약 2.7:1)도 알고 씀.
// 예외는 14px 이상 + 600 이상의 짧은 강조 숫자, 띠 안 흰 작은 버튼, 고른 바꾸기 칩만(2026-11-09 글자 버튼은 모두 회색이라 예외 없음. tokens.css `--brand` 주석, DESIGN.md 색, CLAUDE.md 브랜드 색).
// 체크 원, 진행 원·막대, + 버튼(FAB)은 글자가 없는 그래픽이라 axe color-contrast 대상이 아님.
// 이 선택자에 걸리는 요소(또는 그 안의 글자)만 color-contrast에서 뺌. 나머지 규칙과 요소는 그대로 검사함.
const ORANGE_TEXT = [
  '.hg-sechead__count b', // “저축·투자 1/2”의 한 개수
  ':is(.hg-card, .hg-list, .hg-checklist) .hg-btn--secondary', // 카드 안 보조 버튼의 오렌지 글자(‘초대 취소’, ‘링크 복사’ 등, 2026-11-11 사용자 결정, 14px 이상 700)
  '.hg-plan__block--soft', // 옅은 오렌지 판 위 버튼의 오렌지 글자(W-01 ‘월급 입력하기’, 2026-11-19 사용자 결정, 14px 이상 700)
  '.hg-form__val', // 한 화면 입력 요약 문장의 금액(22px 700, 2026-11-23 사용자 결정: 이름은 ink, 금액 자리만 오렌지)
  '.hg-payday__chip.is-on, .hg-payday__custom.is-on', // 월급날 고르기 고른 칩·직접 입력한 숫자의 오렌지 글자(PaydayPicker, 2026-11-25 사용자 결정 A안, 17px 700 짧은 말)
  '.hg-chip--sm.is-selected', // 고른 작은 칩의 오렌지 글자(S-20 묶음 칩, 기간·필터 칩, 2026-11-20 사용자 결정, 13px 600)
  '.hg-w02summary .hg-chip.is-selected', // W-02 누구 몫 칩의 고른 칸(2026-12-18 사용자 결정: 옅은 오렌지 판 + 오렌지 글자 15/700 짧은 이름)
  '.hg-whochips .hg-chip.is-selected', // 자산 관리 F-01 누구 것 칩(2026-12-21 사용자 결정, W-02와 같은 칩)
  '.hg-receipt__row.is-new', // W-01 새 항목 강조 2초 동안 이름·금액 글자(2026-11-23, 16px 600·700)
  '.hg-badge--brand, .hg-badge--done', // 옅은 오렌지 판 위 배지의 오렌지 글자(2026-11-23 사용자 결정, 2026-11-24부터 13px 700. 달성 배지는 BRAND_FILL)
  '.hg-celebrate__eyebrow', // 축하 머리글(W-12, O-60, P-10, 2026-11-23 사용자 결정, 14px 600)
  '.hg-w02hero__saved b', // W-02 “저축·투자 n원 모았어요”의 금액(2026-11-23 사용자 결정, 600)
  '.hg-plansum__title em', // W-01 요약 문장 “월급의 40%를 …”의 퍼센트(2026-12-03 사용자 결정 ‘도넛 오렌지 C안’으로 chart-save가 브랜드 오렌지가 되며 2.7:1, 17px 700 짧은 숫자)
  '.hg-together__em', // 홈 H-10 C안 문장 “목표까지 n원 남았어요”의 금액(2026-11-26 사용자 결정 ‘같이 모으기 C안’, 15px 700 짧은 금액)
  '.hg-cal__todaymark', // 일정이 없는 오늘 칸의 ‘Today’(2026-12-28 사용자 결정 ‘투데이 글자 프라이머리로’, 13px 짧은 한 단어)
  '.hg-cal__day.is-today .hg-cal__num', // 달력 칸 오늘 숫자(15px 700 짧은 숫자, 2026-11-24 K안 사용자 결정: 오늘은 오렌지 숫자, 고른 날 회색 판 위에서도 같음)
  '.hg-banner--line .hg-btn--secondary', // 공지 띠 안 흰 작은 버튼의 오렌지 글자(‘보기’). 홈 초대 띠는 2026-11-11부터 코코아 HubBand라 예외 없음
].join(', ');

const settled = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        // 끝나지 않는 애니메이션(O-70 기다리는 점 셋처럼 무한 반복)은 기다리면 영영 안 끝난다
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => null)),
    ),
  );

export async function axe(page: Page) {
  // 주 버튼이 켜지며 바탕색이 바뀌는 중에 재면 중간 색으로 대비가 모자라 보임(느린 CI에서만): 전환이 끝난 뒤에 잼
  await settled(page);
  let r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  // 재는 동안 새로 시작한 움직임(2026-12-31 본문 단 150ms 페이드: 데이터가 더 오면 단이 다시 그려지며 다시 옅어짐)이
  // 있으면 투명도 때문에 대비가 모자라 보인다. 대비 위반이 있으면 움직임이 끝난 뒤 한 번 더 재서 그 결과를 쓴다(진짜 위반은 그대로 남는다)
  if (r.violations.some((v) => v.id === 'color-contrast')) {
    await settled(page);
    r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  }
  const violations = await Promise.all(
    r.violations.map(async (v) => {
      if (v.id !== 'color-contrast') return v;
      const keep = await Promise.all(
        v.nodes.map(async (n) => {
          if (BRAND_FILL.test(`${n.html} ${n.target.join(' ')}`)) return false;
          const sel = n.target.length === 1 ? n.target[0] : undefined;
          if (typeof sel !== 'string') return true;
          const orange = await page
            .evaluate(([s, o]) => !!document.querySelector(s)?.closest(o), [
              sel,
              ORANGE_TEXT,
            ] as const)
            .catch(() => false);
          return !orange;
        }),
      );
      return { ...v, nodes: v.nodes.filter((_, i) => keep[i]) };
    }),
  );
  return { ...r, violations: violations.filter((v) => v.nodes.length > 0) };
}
