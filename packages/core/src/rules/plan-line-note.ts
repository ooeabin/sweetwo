// 월 수입 계획 줄 보조 줄(docs/spec/20-salary-plan.md W-01 5c).
// 2026-12-17 사용자 결정으로 저축·투자 줄 보조 줄(모은 금액·목표 금액·진행 %)은 모두 없앴다 —
// 남는 것은 메모뿐이라 `joinLineNote`만 둔다(자동 줄 글자 `autoShort`는 2026-12-30 열과 함께 지움).

/** 줄 보조 줄 이음: 앞 글자를 맨 앞에 두고 나머지를 뒤에(화면은 한 줄, 넘치면 뒤쪽 말줄임) */
export function joinLineNote(
  head: string | undefined,
  rest: (string | undefined)[],
): string | undefined {
  const parts = [head, ...rest].filter((x): x is string => !!x);
  return parts.length ? parts.join(', ') : undefined;
}
