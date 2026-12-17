import type { Won } from '../money';

// W-01 저축·투자 줄 보조 줄(docs/spec/20-salary-plan.md W-01 5c, 2026-11-19 사용자 결정: 짧게).
// 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’: 목표 금액·진행 %·‘달성’이 없어져
// 보조 줄은 모은 금액 한 줄뿐이다(0원이면 줄 없음).
// 자동 줄의 “25일 자동”은 앞에 두고 이 글자는 뒤에 이음(한 줄을 넘으면 뒤가 말줄임): `joinLineNote`

export interface SavingNoteInput {
  /** 모은 금액 */
  saved: Won;
}

/**
 * 저축·투자 줄 보조 줄 조각: 모은 게 있으면 “모은 금액 220만 원”, 없으면 줄 없음(undefined).
 * won = 금액 글자(가리기 포함)
 */
export function savingLineNote(o: SavingNoteInput, won: (n: Won) => string): string | undefined {
  return o.saved > 0 ? `모은 금액 ${won(o.saved)}` : undefined;
}

/** 나가는 날 짧은 글자 “25일 자동”(day = “25일”, “말일”, “월급날”) */
export const autoShort = (day: string) => `${day} 자동`;

/** 줄 보조 줄 이음: 자동 정보를 맨 앞에 두고 나머지를 뒤에(화면은 한 줄, 넘치면 뒤쪽 말줄임) */
export function joinLineNote(
  auto: string | undefined,
  rest: (string | undefined)[],
): string | undefined {
  const parts = [auto, ...rest].filter((x): x is string => !!x);
  return parts.length ? parts.join(', ') : undefined;
}
