import { type Won } from '../money';
import { type SpendCategory } from './spend-category';
import { type YearMonth } from '../onboarding/month';
import { savingNeed } from './saving-item';

// 월급 계획 추천값(docs/spec/17-onboarding-2.md O-50, 06-calc-allocation.md 3장, 18 P-06).
// 2026-11-08 ADR 0007: 비상금 기본 항목 없음, 저금 줄 = 저금 항목(목표 금액·기한이 있으면 월 필요액까지).

// 줄 종류 'send'·'shared_account'는 DB enum에만 남은 옛 값(2026-11-30 ADR 0011로 없앰, 서버가 받지 않음).
// 앱 화면 PR(3·4)이 마지막 비교를 지운 뒤 타입에서도 뺌.
export type SplitKind =
  'saving' | 'fixed' | 'living' | 'allowance' | 'custom' | 'send' | 'shared_account';

export interface SplitLineDraft {
  kind: SplitKind;
  amount: Won;
  /** 지출 묶음(직접 추가 줄만, 2026-11-27 ‘대분류 안 소분류’) */
  category?: SpendCategory;
  /** 저금 줄의 저금 항목 id(DB goal_id) */
  goalId?: string;
  /** 용돈 줄의 사람(있던 줄만, 2026-12-01부터 앱·서버가 새로 만들지 않음) */
  userId?: string;
  /** 직접 추가 줄 */
  name?: string;
  /** 저금 줄: 월 필요액(목표 금액과 기한이 있는 저금 항목만) */
  need?: Won | null;
}

/** 1만 원 단위 반올림 */
export const round10k = (v: number): Won => Math.round(v / 10_000) * 10_000;
const floor10k = (v: number): Won => Math.floor(v / 10_000) * 10_000;

// 2026-11-15 3차 검토 D1: 추천 고정지출·생활비 줄은 새로 만들지 않음(가짜 숫자를 확인하게 하는 숙제가 됨).
// 2026-12-01 사용자 결정(ADR 0011 고친 점): 용돈 줄도 새로 만들지 않음(예전 실수령 × 10%, 합류한 사람 10% 포함).
//
// 2026-12-03 사용자 결정 “온보딩 끝나고 들어왔을 때 기본 템플릿이 추천값으로 구성돼 있어야 함”:
// 위 D1을 되돌려 **추천 지출 줄**을 다시 만든다. 가짜 숫자가 숙제가 되지 않게 범위를 좁힘 —
// 누구나 내는 다섯 줄만(월세·식비·공과금·휴대폰 요금·대중교통비, 지출 이름 칩에 있는 이름 그대로),
// 금액은 월급 비율로 1만 원 단위 내림, 월급이 없으면 줄도 없음. 남는 금액은 미계획으로 두어 저축·투자를 부른다.
// 지출 줄이 이미 있으면(‘추천값으로 다시 채우기’) 그 줄을 그대로 두고 새로 만들지 않는다.

/** 추천 지출 줄(2026-12-03): 이름은 W-01e 지출 칩과 같은 말, 묶음도 그 칩의 묶음 */
export const RECOMMENDED_SPEND: readonly { name: string; category: SpendCategory; share: number }[] =
  [
    { name: '월세', category: 'housing', share: 0.2 },
    { name: '식비', category: 'living', share: 0.15 },
    { name: '공과금', category: 'housing', share: 0.05 },
    { name: '휴대폰 요금', category: 'living', share: 0.03 },
    { name: '대중교통비', category: 'transport', share: 0.05 },
  ];

/** 추천 지출 줄 만들기: 월급 비율 × 1만 원 단위 내림, 0원이면 그 줄은 없음 */
export function recommendSpendLines(income: Won): SplitLineDraft[] {
  if (income <= 0) return [];
  return RECOMMENDED_SPEND.map((r) => ({
    kind: 'custom' as const,
    name: r.name,
    category: r.category,
    amount: floor10k(income * r.share),
  })).filter((l) => l.amount > 0);
}

/** 저금 항목(추천값 재료). 목표 금액·기한이 있으면 월 필요액까지 채움 */
export interface SavingPlanItem {
  id: string;
  target: Won | null;
  saved: Won;
  deadline: YearMonth | null;
}

export interface RecommendInput {
  /** 월급 계획 수입(연결되면 두 사람 합) */
  income: Won;
  /** 저금 줄 순서대로(저금 묶음 순서 = 만든 순서) */
  items: SavingPlanItem[];
  /** 지금 저금 줄 금액. 월 필요액이 없는 항목(목표 금액·기한 없음)은 이 금액 그대로(06 3-2) */
  current?: Record<string, Won>;
  /** 금액을 그대로 두는 저금 줄(남의 몫 저축·투자 줄, core refillLocks, ADR 0011 결정 4) */
  keep?: Record<string, Won>;
  /**
   * 직접 추가한 지출 줄(W-01 ‘추천값으로 다시 채우기’, 2026-11-12 QA 5구간 D1). 금액 그대로 두고 지출 줄 맨 뒤에 그대로 돌려줌.
   * 저금은 수입에서 이 줄들을 뺀 남은 금액에서(06 3-2, 2026-11-28 고정지출·생활비 기본 줄 없앰: 지출은 모두 직접 추가 줄)
   */
  custom?: { name: string; amount: Won }[];
  /**
   * 처음 만드는 템플릿이면 true: 지출 줄이 하나도 없을 때 추천 지출 줄 다섯을 넣는다
   * (2026-12-03 사용자 결정 “온보딩 끝나고 들어왔을 때 기본 템플릿이 추천값으로 구성돼 있어야 함”).
   * ‘추천값으로 다시 채우기’는 주지 않는다 — 이미 쓰고 있는 계획의 지출을 앱이 지어내지 않게
   */
  spend?: boolean;
  now?: Date;
}

/**
 * 처음 채우는 값(O-50, W-01 ‘추천값으로 다시 채우기’).
 * 직접 추가한 지출 줄(custom)은 금액 그대로 두고 먼저 뗌(2026-11-28 고정지출·생활비 기본 줄은 없음,
 * 2026-12-01 용돈 줄도 없앰: 서버가 지우고 받지 않음). 그대로 두는 저금 줄(keep, 월 필요액이 없는 항목의 지금 금액)을
 * 먼저 떼고, 남은 금액을 저금 묶음 순서대로 월 필요액만큼(모자라면 남은 만큼). 저금 항목이 없으면 줄 없음(모두 미계획 금액).
 * 2026-12-07 사용자 결정: **0원 줄은 내지 않는다**(0원 줄은 확인 목록에 생기지도 않아 아무 일도 안 함).
 * 돈이 모자라 0원이 된 저금 줄은 줄째로 빠지고 그 금액은 미계획으로 남는다. 서버 save_split도 0원 줄을 빼고 저장한다
 */
export function recommendSplit(o: RecommendInput): SplitLineDraft[] {
  const income = Math.max(o.income, 0);
  const custom = (o.custom ?? []).map((c) => ({
    kind: 'custom' as const,
    name: c.name,
    amount: Math.max(c.amount, 0),
  }));
  // 처음 만들 때(spend)만 추천 지출 줄. 지출 줄이 이미 있으면 그대로 둔다(‘추천값으로 다시 채우기’)
  const spend = custom.length > 0 ? custom : o.spend ? recommendSpendLines(income) : [];
  const customSum = spend.reduce((t, c) => t + c.amount, 0);
  const plan = o.items.map((it) => {
    const need = savingNeed(it, o.now);
    const fixedAmount = o.keep?.[it.id] ?? (need === null ? (o.current?.[it.id] ?? 0) : undefined);
    return { it, need, fixedAmount };
  });
  const kept = plan.reduce((t, p) => t + (p.fixedAmount ?? 0), 0);
  let left = income - customSum - kept;
  const savings: SplitLineDraft[] = plan.map(({ it, need, fixedAmount }) => {
    if (fixedAmount !== undefined)
      return { kind: 'saving', goalId: it.id, amount: fixedAmount, need };
    const amount = Math.max(Math.min(need ?? 0, floor10k(left)), 0);
    left -= amount;
    return { kind: 'saving', goalId: it.id, amount, need };
  });
  return [...savings, ...spend].filter((l) => l.amount > 0);
}

/** 미계획 금액 = 수입 − 모든 줄 합계. 음수면 모자람(2026-11-30 ADR 0011: 보내기 줄 없음) */
export const leftover = (income: Won, lines: readonly Pick<SplitLineDraft, 'amount'>[]): Won =>
  income - lines.reduce((s, l) => s + l.amount, 0);

/**
 * 줄 설정 기본값(06 3-1, 서버 split_line_defaults 트리거): ‘체크리스트에 넣기’ = 생활비(옛 kind living, 서버가 직접 추가 줄로 바꿔 넣을 때도 끈 채)·용돈이 아니면 켬,
 * ‘은행에서 자동으로 나가요’ = 옛 보내기·같이 쓰는 통장만 켬(서버 트리거 그대로, 2026-11-30 두 종류는 서버가 받지 않아 지금 줄은 모두 끔). 나가는 날 기본 null(= 월급날, 날짜 없음은 1일).
 * 직접 추가 줄은 만들 때 고름(06 [확인 필요])
 */
export const splitLineDefaults = (kind: SplitKind) => ({
  inChecklist: kind !== 'living' && kind !== 'allowance',
  autoPay: kind === 'send' || kind === 'shared_account',
  autoDay: null as number | null,
});

export interface JointRefillInput {
  /** 지금 공동 월급 계획 줄(시작한 사람이 정한 값) */
  lines: SplitLineDraft[];
  /** 합류한 사람 실수령 */
  income: Won;
  /** 저금 줄의 저금 항목(월 필요액 계산) */
  items: SavingPlanItem[];
  now?: Date;
}

/**
 * 합류: 공동 월급 계획 다시 채우기(18 P-06). 있던 줄은 줄이지 않음. 늘어난 수입을 저금 묶음 순서대로
 * 목표 금액·기한이 있는 항목의 월 필요액까지 더함. 남으면 미계획 금액.
 * 2026-12-01 사용자 결정: 합류한 사람 용돈 줄(예전 실수령 × 10%)은 만들지 않음
 */
export function jointRefill(o: JointRefillInput): SplitLineDraft[] {
  let extra = Math.max(o.income, 0);
  return o.lines.map((l) => {
    if (l.kind !== 'saving') return l;
    const it = o.items.find((x) => x.id === l.goalId);
    const need = it ? savingNeed(it, o.now) : null;
    const add = need === null ? 0 : Math.max(Math.min(need - l.amount, floor10k(extra)), 0);
    extra -= add;
    return { ...l, amount: l.amount + add };
  });
}
