import { z } from 'zod';
import { MAX_WON, type Won } from '../money';

// 저금 항목(docs/spec/20-salary-plan.md ‘저금 항목’, 06-calc-allocation.md 4장·5장, ADR 0007).
// 모은 금액은 서버 goal_saved(시작할 때 모은 금액 + 체크한 저금 줄 합)가 정본, 여기 savedFromLines는 같은 식(테스트·미리보기용).

/** 체크리스트 저금 줄 한 줄(체크 상태와 실제 보낸 금액) */
export interface SavingCheckLine {
  goal_id: string | null;
  kind: string;
  state: string;
  planned: Won;
  actual: Won | null;
}

/**
 * 모은 금액 = 시작할 때 모은 금액 + 그 저금 항목 저금 줄을 체크한 금액 합(다른 금액이면 그 금액).
 * ‘못 함’·체크 안 함은 더하지 않음(06 4-1, 시작할 때 모은 금액은 2026-11-09 ADR 0007 고침)
 */
export function savedFromLines(id: string, lines: SavingCheckLine[], start: Won = 0): Won {
  return (
    start +
    lines
      .filter((l) => l.goal_id === id && l.kind === 'saving' && l.state === 'checked')
      .reduce((t, l) => t + (l.actual ?? l.planned), 0)
  );
}

/** v2.2 돈 움직임(goal_move). reason_code가 null이면 옛 넣기·빼기라 셈하지 않음(서버 goal_saved 계약 6) */
export interface SavingMove {
  goal_id: string;
  kind: 'in' | 'out';
  amount: Won;
  reason_code: string | null;
  money_in_id?: string | null;
  created_at?: string;
  deleted_at?: string | null;
}

/** 모은 금액에 셈하는 움직임 합(in +, out −). 지운 것·옛 기록(reason_code 없음) 빼고 */
export const savedFromMoves = (id: string, moves: readonly SavingMove[]): Won =>
  moves
    .filter((m) => m.goal_id === id && !m.deleted_at && m.reason_code !== null)
    .reduce((t, m) => t + (m.kind === 'in' ? m.amount : -m.amount), 0);

/**
 * 모은 금액(06 4-1, 서버 goal_saved): 이미 모은 금액 + 확인한 저금 줄(자동 확인 포함) + 돈 움직임(수입 입력하기,
 * 자동 넣기, 바로잡기, 잔액 맞추기, 냈어요 −)
 */
export const savedTotal = (
  id: string,
  o: { start?: Won; lines?: SavingCheckLine[]; moves?: readonly SavingMove[] },
): Won => savedFromLines(id, o.lines ?? [], o.start ?? 0) + savedFromMoves(id, o.moves ?? []);

/**
 * 이번 달 +(06 5-6, H-10 “이번 달 +190만 원”, 북극성 ‘모음’ 8-1): 그 달 늘어난 것 중 저금 줄 확인(자동 포함) +
 * 날짜 없는 사람 자동 넣기(auto) + 수입 입력하기로 넣은 금액. 바로잡기·잔액 맞추기·냈어요·이미 모은 금액은 뺌.
 * lines는 이번 달(대표 사이클) 확인 목록 줄, moves는 그 기간(from~to, KST 날짜) 안의 움직임
 */
export function savingMonthGain(
  ids: readonly string[],
  o: {
    lines: SavingCheckLine[];
    moves: readonly (SavingMove & { on: string })[];
    from: string;
    to: string;
  },
): Won {
  const set = new Set(ids);
  const fromLines = o.lines
    .filter(
      (l) =>
        l.goal_id !== null && set.has(l.goal_id) && l.kind === 'saving' && l.state === 'checked',
    )
    .reduce((t, l) => t + (l.actual ?? l.planned), 0);
  const fromMoves = o.moves
    .filter(
      (m) =>
        set.has(m.goal_id) &&
        !m.deleted_at &&
        m.kind === 'in' &&
        m.on >= o.from &&
        m.on <= o.to &&
        (m.reason_code === 'auto' || !!m.money_in_id),
    )
    .reduce((t, m) => t + m.amount, 0);
  return fromLines + fromMoves;
}

// 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’: 저축·투자에는 목표 금액·기한·이미 모은 금액이 없고,
// 그래서 달성(achieved)이라는 상태도 없다. 남는 상태는 모으는 중과 그만 모음 둘뿐이다
export type SavingState = 'saving' | 'closed';

/** 상태(20 ‘그만 모음’): 그만 모음 > 모으는 중 */
export function savingState(g: { closed_at: string | null }): SavingState {
  return g.closed_at ? 'closed' : 'saving';
}

/**
 * 저금 항목 추가(W-11) 입력: 이름 1~20자 + 매달 금액 1만 원 단위(0원 가능).
 * 2026-12-17 사용자 결정으로 목표 금액·기한·이미 모은 금액 칸은 없앴다(서버 add_saving_item과 같은 검사)
 */
export const savingItemInput = () =>
  z.object({
    name: z.string().trim().min(1).max(20),
    monthly: z
      .number()
      .int()
      .min(0)
      .max(MAX_WON)
      .refine((v) => v % 10_000 === 0),
  });
export type SavingItemInput = z.infer<ReturnType<typeof savingItemInput>>;

/** add_saving_item 응답(새 저금 항목 id) */
export const savingItemId = z.string().uuid();
