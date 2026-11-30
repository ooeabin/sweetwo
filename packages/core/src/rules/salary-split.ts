import { type Won } from '../money';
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
  /** 저금 줄의 저금 항목 id(DB goal_id) */
  goalId?: string;
  /** 용돈 줄(합쳐서면 사람마다 1줄) */
  userId?: string;
  /** 직접 추가 줄 */
  name?: string;
  /** 저금 줄: 월 필요액(목표 금액과 기한이 있는 저금 항목만) */
  need?: Won | null;
}

/** 1만 원 단위 반올림 */
export const round10k = (v: number): Won => Math.round(v / 10_000) * 10_000;
const floor10k = (v: number): Won => Math.floor(v / 10_000) * 10_000;

// 2026-11-15 3차 검토 D1: 추천 고정지출·생활비 줄은 새로 만들지 않음(가짜 숫자를 확인하게 하는 숙제가 됨). 용돈만 추천 비율.
export const ALLOWANCE_RATE = 0.1;

/** 저금 항목(추천값 재료). 목표 금액·기한이 있으면 월 필요액까지 채움 */
export interface SavingPlanItem {
  id: string;
  target: Won | null;
  saved: Won;
  deadline: YearMonth | null;
}

export interface RecommendInput {
  /** 월급 계획 수입(합쳐서면 두 사람 합) */
  income: Won;
  /** 용돈 줄을 받을 사람과 그 사람 실수령 */
  people: { userId: string; income: Won }[];
  /** 저금 줄 순서대로(저금 묶음 순서 = 만든 순서) */
  items: SavingPlanItem[];
  /** 지금 저금 줄 금액. 월 필요액이 없는 항목(목표 금액·기한 없음)은 이 금액 그대로(06 3-2) */
  current?: Record<string, Won>;
  /** 금액을 그대로 두는 저금 줄(남의 몫 저축·투자 줄, core refillLocks, ADR 0011 결정 4) */
  keep?: Record<string, Won>;
  /** 금액을 그대로 두는 용돈 줄(사람 id → 지금 금액, 남의 용돈 줄, core refillLocks. 서버가 남의 몫 금액 변경을 거절) */
  lockedAllowance?: Record<string, Won>;
  /**
   * 직접 추가한 지출 줄(W-01 ‘추천값으로 다시 채우기’, 2026-11-12 QA 5구간 D1). 금액 그대로 두고 지출 줄 맨 뒤에 그대로 돌려줌.
   * 저금은 수입에서 이 줄들과 용돈을 뺀 남은 금액에서(06 3-2, 2026-11-28 고정지출·생활비 기본 줄 없앰: 지출은 모두 직접 추가 줄)
   */
  custom?: { name: string; amount: Won }[];
  /**
   * 합쳐서(2026-11-13, 06 3-2): 용돈을 사람마다 같은 금액 = 두 사람 실수령 합 × 10% ÷ 사람 수(1만 원 반올림).
   * 없거나 false면 사람마다 그 사람 실수령 × 10%(각자, 예전)
   */
  equalAllowance?: boolean;
  now?: Date;
}

/**
 * 처음 채우는 값(O-50, W-01 ‘추천값으로 다시 채우기’).
 * 직접 추가한 지출 줄(custom)은 금액 그대로 두고 먼저 뗌(2026-11-28 고정지출·생활비 기본 줄은 없음).
 * 용돈 = 사람마다 실수령 × 10%. 그대로 두는 저금 줄(keep, 월 필요액이 없는 항목의 지금 금액)을
 * 먼저 떼고, 남은 금액을 저금 묶음 순서대로 월 필요액만큼(모자라면 남은 만큼, 그다음은 0원). 저금 항목이 없으면 여유 자금.
 */
export function recommendSplit(o: RecommendInput): SplitLineDraft[] {
  const income = Math.max(o.income, 0);
  const custom = (o.custom ?? []).map((c) => ({
    kind: 'custom' as const,
    name: c.name,
    amount: Math.max(c.amount, 0),
  }));
  const customSum = custom.reduce((t, c) => t + c.amount, 0);
  const same = o.equalAllowance ? equalAllowance(o.people.map((p) => p.income)) : null;
  const allowances = o.people.map((p) => ({
    kind: 'allowance' as const,
    userId: p.userId,
    amount:
      o.lockedAllowance?.[p.userId] ?? same ?? round10k(Math.max(p.income, 0) * ALLOWANCE_RATE),
  }));
  const plan = o.items.map((it) => {
    const need = savingNeed(it, o.now);
    const fixedAmount = o.keep?.[it.id] ?? (need === null ? (o.current?.[it.id] ?? 0) : undefined);
    return { it, need, fixedAmount };
  });
  const kept = plan.reduce((t, p) => t + (p.fixedAmount ?? 0), 0);
  let left = income - customSum - allowances.reduce((s, a) => s + a.amount, 0) - kept;
  const savings: SplitLineDraft[] = plan.map(({ it, need, fixedAmount }) => {
    if (fixedAmount !== undefined)
      return { kind: 'saving', goalId: it.id, amount: fixedAmount, need };
    const amount = Math.max(Math.min(need ?? 0, floor10k(left)), 0);
    left -= amount;
    return { kind: 'saving', goalId: it.id, amount, need };
  });
  return [...savings, ...allowances, ...custom];
}

/** 미계획 금액 = 수입 − 모든 줄 합계. 음수면 모자람(2026-11-30 ADR 0011: 보내기 줄 없음) */
export const leftover = (income: Won, lines: readonly Pick<SplitLineDraft, 'amount'>[]): Won =>
  income - lines.reduce((s, l) => s + l.amount, 0);

/**
 * 합쳐서 같은 용돈(06 3-2, 2026-11-13): 두 사람 실수령 합 × 10% ÷ 사람 수, 1만 원 단위 반올림.
 * 예: 350만 + 280만 = 630만 × 10% = 63만 ÷ 2 = 31.5만 → 32만 원씩. 사람이 없으면 0
 */
export function equalAllowance(incomes: readonly Won[]): Won {
  if (incomes.length === 0) return 0;
  const total = incomes.reduce((t, v) => t + Math.max(v, 0), 0);
  // 정수로: total × 10 ÷ 100 ÷ n = total ÷ (10n)
  return round10k(total / (10 * incomes.length));
}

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

export interface JoinerSplitInput {
  /** 합류한 사람 실수령과 id */
  income: Won;
  userId: string;
}

/**
 * 각자: 합류한 사람 월급 계획 추천값(18 P-06 각자). 용돈 = 실수령 × 10%만(고정지출·생활비 추천 줄은 2026-11-15에 없앰).
 * 저금 줄은 없음(저금 항목은 각자 자기 월급 계획에만, 합류한 사람이 직접 추가, ADR 0007). 나머지는 미계획 금액
 */
export function joinerSplit(o: JoinerSplitInput): SplitLineDraft[] {
  const income = Math.max(o.income, 0);
  return [{ kind: 'allowance', userId: o.userId, amount: round10k(income * ALLOWANCE_RATE) }];
}

export interface JointRefillInput {
  /** 지금 공동 월급 계획 줄(시작한 사람이 정한 값) */
  lines: SplitLineDraft[];
  /** 합류한 사람 실수령과 id */
  income: Won;
  userId: string;
  /** 저금 줄의 저금 항목(월 필요액 계산) */
  items: SavingPlanItem[];
  now?: Date;
}

/**
 * 합쳐서: 공동 월급 계획 다시 채우기(18 P-06 합쳐서). 있던 줄은 줄이지 않음. 합류한 사람 용돈 줄(실수령 × 10%)을 더하고,
 * 늘어난 수입 − 그 용돈을 저금 묶음 순서대로 목표 금액·기한이 있는 항목의 월 필요액까지 더함. 남으면 여유 자금.
 */
export function jointRefill(o: JointRefillInput): SplitLineDraft[] {
  const income = Math.max(o.income, 0);
  const allowance = round10k(income * ALLOWANCE_RATE);
  let extra = income - allowance;
  const lines = o.lines.map((l) => {
    if (l.kind !== 'saving') return l;
    const it = o.items.find((x) => x.id === l.goalId);
    const need = it ? savingNeed(it, o.now) : null;
    const add = need === null ? 0 : Math.max(Math.min(need - l.amount, floor10k(extra)), 0);
    extra -= add;
    return { ...l, amount: l.amount + add };
  });
  const has = lines.some((l) => l.kind === 'allowance' && l.userId === o.userId);
  return has
    ? lines
    : [...lines, { kind: 'allowance' as const, userId: o.userId, amount: allowance }];
}
