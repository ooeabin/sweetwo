import { describe, expect, it } from 'vitest';
import {
  jointRefill,
  recommendSpendLines,
  leftover,
  splitLineDefaults,
  recommendSplit,
  round10k,
  type SavingPlanItem,
} from './salary-split';

// 기획서 예시(06 3-2, 17 O-50, 18 P-06): 찬우 실수령 350만, 오늘 2026년 10월.
// 저금 항목 내 집 마련(목표 1억 5,000만, 기한 2031년 10월), 적금(목표 금액 없음, 지금 30만)
const now = new Date('2026-10-26T03:00:00Z');
const home: SavingPlanItem = { id: 'h', target: 150_000_000, saved: 0, deadline: '2031-10' };
const savings: SavingPlanItem = { id: 's', target: null, saved: 0, deadline: null };

describe('recommendSplit: 온보딩 직후(저금 항목 없음)', () => {
  const lines = recommendSplit({ income: 3_500_000, items: [], now });
  it('찬우 350만 예시: 줄 없음(용돈 줄도 만들지 않음, 2026-12-01), 미계획 금액 350만', () => {
    expect(lines).toEqual([]);
    expect(leftover(3_500_000, lines)).toBe(3_500_000);
  });
  it('연결된 두 사람(수입 620만)이어도 용돈 줄 없음', () => {
    expect(recommendSplit({ income: 6_200_000, items: [], now })).toEqual([]);
  });
});

// 2026-12-03 사용자 결정 “온보딩 끝나고 들어왔을 때 기본 템플릿이 추천값으로 구성돼 있어야 함”
describe('추천 지출 줄(처음 만드는 템플릿만, spend)', () => {
  const lines = recommendSplit({ income: 3_500_000, items: [], spend: true, now });
  it('다섯 줄, 월급 비율 × 1만 원 단위 내림', () => {
    expect(lines.map((l) => [l.name, l.amount])).toEqual([
      ['월세', 700_000],
      ['식비', 520_000],
      ['공과금', 170_000],
      ['휴대폰 요금', 100_000],
      ['대중교통비', 170_000],
    ]);
    expect(lines.every((l) => l.kind === 'custom')).toBe(true);
    expect(lines.map((l) => l.category)).toEqual([
      'housing',
      'living',
      'housing',
      'living',
      'transport',
    ]);
  });
  it('남는 금액은 미계획(계획이 월급을 넘지 않음)', () => {
    expect(leftover(3_500_000, lines)).toBe(1_840_000);
  });
  it('월급이 0원이면 줄 없음', () => {
    expect(recommendSpendLines(0)).toEqual([]);
  });
  it('저금 항목이 있으면 지출을 뺀 남은 금액에서 저금을 채움', () => {
    const l = recommendSplit({ income: 3_500_000, items: [home], spend: true, now });
    // 추천 지출 166만 → 남은 184만까지만 저금(월 필요액 246만보다 적음)
    expect(l.find((x) => x.goalId === 'h')?.amount).toBe(1_840_000);
    expect(leftover(3_500_000, l)).toBe(0);
  });
  it('지출 줄이 이미 있으면 추천 지출을 만들지 않음(‘추천값으로 다시 채우기’)', () => {
    const l = recommendSplit({
      income: 3_500_000,
      items: [],
      custom: [{ name: '관리비', amount: 880_000 }],
      spend: true,
      now,
    });
    expect(l.map((x) => x.name)).toEqual(['관리비']);
  });
});

describe('recommendSplit: 추천값으로 다시 채우기(06 3-2 두 번째 예시)', () => {
  const lines = recommendSplit({
    income: 3_500_000,
    items: [savings, home],
    current: { s: 300_000, h: 0 },
    now,
  });
  it('목표 금액 없는 적금은 지금 금액 그대로 30만', () =>
    expect(lines.find((l) => l.goalId === 's')?.amount).toBe(300_000));
  it('내 집 마련 월 필요액 246만', () => {
    expect(lines.find((l) => l.goalId === 'h')?.need).toBe(2_460_000);
  });
  // 2026-11-28: 고정지출·생활비 기본 줄 없앰. 직접 추가 줄(관리비·식비)은 금액 그대로 뗌. 2026-12-01 용돈 줄 없음
  it('직접 추가 관리비 88만·식비 88만은 그대로 둔 채 남은 144만', () => {
    const kept = recommendSplit({
      income: 3_500_000,
      items: [savings, home],
      current: { s: 300_000, h: 0 },
      custom: [
        { name: '관리비', amount: 880_000 },
        { name: '식비', amount: 880_000 },
      ],
      now,
    });
    expect(kept.find((l) => l.goalId === 'h')?.amount).toBe(1_440_000);
    expect(leftover(3_500_000, kept)).toBe(0);
    expect(kept.map((l) => l.kind)).toEqual(['saving', 'saving', 'custom', 'custom']);
  });
  it('지출 줄이 없으면 남은 320만 → 내 집 마련 월 필요액 246만, 미계획 금액 74만', () => {
    expect(lines.find((l) => l.goalId === 'h')?.amount).toBe(2_460_000);
    expect(leftover(3_500_000, lines)).toBe(740_000);
    expect(lines.map((l) => l.kind)).toEqual(['saving', 'saving']);
  });
  it('파트너 탭: 파트너 저금 줄은 그대로 두고 그만큼 빼고 채움', () => {
    const l = recommendSplit({
      income: 2_700_000,
      items: [home],
      keep: { h: 300_000 },
      now,
    });
    expect(l.find((x) => x.goalId === 'h')?.amount).toBe(300_000);
  });
  it('1만 원 반올림', () => expect(round10k(875_000)).toBe(880_000));
});

describe('recommendSplit: 직접 추가한 지출 줄은 금액 그대로(06 3-2, 2026-11-12 D1)', () => {
  const custom = [{ name: '관리비', amount: 150_000 }];
  it('찬우 350만 + 관리비 15만: 관리비 15, 미계획 금액 335', () => {
    const lines = recommendSplit({
      income: 3_500_000,
      items: [],
      custom,
      now,
    });
    expect(lines.map((l) => [l.kind, l.name ?? '', l.amount])).toEqual([
      ['custom', '관리비', 150_000],
    ]);
    expect(leftover(3_500_000, lines)).toBe(3_350_000);
  });
  it('저금은 직접 추가 줄을 뺀 남은 금액에서: 적금 30 그대로, 내 집 마련 246, 미계획 금액 59', () => {
    const lines = recommendSplit({
      income: 3_500_000,
      items: [savings, home],
      current: { s: 300_000, h: 0 },
      custom,
      now,
    });
    expect(lines.find((l) => l.goalId === 'h')?.amount).toBe(2_460_000);
    expect(lines.find((l) => l.goalId === 's')?.amount).toBe(300_000);
    expect(lines.find((l) => l.kind === 'custom')?.amount).toBe(150_000);
    expect(leftover(3_500_000, lines)).toBe(590_000);
  });
  // 2026-12-07 사용자 결정: 0원 줄은 내지 않는다(서버 save_split도 0원 줄을 빼고 저장)
  it('여러 줄(순서 그대로), 0원 줄은 뺌', () => {
    const lines = recommendSplit({
      income: 3_000_000,
      items: [],
      custom: [
        { name: '통신비', amount: 100_000 },
        { name: '구독료', amount: 0 },
        { name: '보험료', amount: 200_000 },
      ],
      now,
    });
    expect(lines.filter((l) => l.kind === 'custom').map((l) => [l.name, l.amount])).toEqual([
      ['통신비', 100_000],
      ['보험료', 200_000],
    ]);
    expect(lines.some((l) => l.kind === 'fixed' || l.kind === 'living')).toBe(false);
  });
  it('직접 추가 줄이 수입보다 크면 저금 줄은 아예 없고(0원 줄 없음) 모자람 그대로', () => {
    const lines = recommendSplit({
      income: 1_000_000,
      items: [home],
      custom: [{ name: '대출 상환', amount: 1_200_000 }],
      now,
    });
    expect(lines.find((l) => l.goalId === 'h')).toBeUndefined();
    expect(leftover(1_000_000, lines)).toBe(-200_000);
  });
  it('직접 추가 줄이 없으면 예전과 같음(06 3-2 첫 예시)', () => {
    const a = recommendSplit({
      income: 3_500_000,
      items: [],
      now,
    });
    const b = recommendSplit({
      income: 3_500_000,
      items: [],
      custom: [],
      now,
    });
    expect(b).toEqual(a);
  });
});

describe('합류 P-06 합쳐서: jointRefill', () => {
  it('620만: 있던 줄(이미 있던 고정지출·생활비 포함)은 그대로, 용돈 줄은 만들지 않음(2026-12-01), 내 집 95 → 246, 적금 30 그대로, 미계획 금액 168', () => {
    const lines = [
      { kind: 'saving' as const, goalId: 'h', amount: 950_000 },
      { kind: 'saving' as const, goalId: 's', amount: 300_000 },
      { kind: 'fixed' as const, amount: 880_000 },
      { kind: 'living' as const, amount: 880_000 },
    ];
    const r = jointRefill({
      lines,
      income: 2_700_000,
      items: [home, savings],
      now,
    });
    expect(r.map((l) => l.amount)).toEqual([2_460_000, 300_000, 880_000, 880_000]);
    expect(r.some((l) => l.kind === 'allowance')).toBe(false);
    expect(leftover(6_200_000, r)).toBe(1_680_000);
  });
});

describe('v2.2 미계획 금액·줄 설정(06 3-1, 3-2)', () => {
  it('미계획 금액 = 수입 − 모든 줄 합(2026-11-30 보내기 줄 없음)', () => {
    expect(leftover(6_300_000, [{ amount: 1_000_000 }, { amount: 400_000 }])).toBe(4_900_000);
  });

  it('줄 설정 기본값(서버 split_line_defaults)', () => {
    expect(splitLineDefaults('saving')).toEqual({
      inChecklist: true,
      autoPay: false,
      autoDay: null,
    });
    expect(splitLineDefaults('living').inChecklist).toBe(false);
    expect(splitLineDefaults('allowance').inChecklist).toBe(false);
    expect(splitLineDefaults('send')).toEqual({ inChecklist: true, autoPay: true, autoDay: null });
    expect(splitLineDefaults('shared_account').autoPay).toBe(true);
    expect(splitLineDefaults('custom')).toEqual({
      inChecklist: true,
      autoPay: false,
      autoDay: null,
    });
  });
});

describe('추천값으로 다시 채우기: 남의 몫 줄 금액은 그대로(ADR 0011 결정 4, core refillLocks)', () => {
  it('상대 몫 저축·투자 줄은 지금 금액 그대로', () => {
    const lines = recommendSplit({
      income: 6_300_000,
      items: [home],
      keep: { h: 100_000 },
      now,
    });
    expect(lines.find((l) => l.goalId === 'h')?.amount).toBe(100_000);
  });
  it('직접 추가한 지출 줄도 뺀 남은 금액에서 저금을 채움', () => {
    const lines = recommendSplit({
      income: 3_500_000,
      items: [home],
      custom: [{ name: '월세', amount: 1_500_000 }],
      now,
    });
    expect(lines.find((l) => l.goalId === 'h')?.amount).toBe(2_000_000);
    expect(leftover(3_500_000, lines)).toBe(0);
  });
});
