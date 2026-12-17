import { z } from 'zod';
import { MAX_WON } from '../money';

// 저금 항목(docs/spec/20-salary-plan.md ‘저금 항목’, ADR 0007).
// 2026-12-17 사용자 결정으로 ‘모은 금액’ 개념 자체를 없앴다(목표 금액·이미 모은 금액에 이어): 저축·투자는
// 이름 + 매달 모을 금액뿐이고, 쌓인 금액을 셈하거나 보여 주지 않는다. 그래서 savedFromLines·savedFromMoves·
// savedTotal·savingMonthGain과 goal_move를 세던 규칙도 모두 없앴다.

// 2026-12-17: 목표 금액·이미 모은 금액·모은 금액이 없어 달성(achieved)이라는 상태도 없다.
// 남는 상태는 모으는 중과 그만 모음 둘뿐이다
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
