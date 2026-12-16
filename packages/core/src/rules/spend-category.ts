import { z } from 'zod';

/**
 * 지출 묶음(대분류) code(2026-11-27 사용자 결정 ‘대분류 안 소분류’, docs/spec/20 ‘W-01e 지출 칩 표’).
 * 서버 split_line.category check 제약(20270105090000_split_line_category + 2026-12-02 ‘finance’ 추가)과 같은 값·순서(W-01 지출 카드 묶음 순서).
 * 묶음 이름과 칩은 앱 copy(spendChipGroups)가 정함
 */
export const SPEND_CATEGORIES = [
  'living',
  'housing',
  'transport',
  'family',
  'finance',
  // 2026-12-02 사용자 결정 ‘대분류 한 줄’로 합치기 전 묶음: 새 줄은 쓰지 않지만 이미 만든 줄이 그대로 보여야 해서 남김
  // (지우기는 2단계, CLAUDE.md ‘스키마는 추가만’). W-01 묶음 순서도 새 다섯 다음
  'telecom',
  'subscription',
  'car',
  'insurance',
  'loan',
  'relation',
] as const;
export type SpendCategory = (typeof SPEND_CATEGORIES)[number];
export const spendCategorySchema = z.enum(SPEND_CATEGORIES);

/**
 * 지출 줄의 묶음. 직접 추가 줄은 저장된 값(모르는 값이면 null), 2026-11-28 생활비 기본 줄(kind living)은 없앰(서버가 직접 추가 줄 ‘생활비’로),
 * 그 밖(고정지출, 용돈, 보내기, 같이 쓰는 통장, 저축·투자)은 묶음 없음
 */
export function spendCategoryOf(l: {
  kind: string;
  category?: string | null;
}): SpendCategory | null {
  if (l.kind !== 'custom') return null;
  const c = spendCategorySchema.safeParse(l.category);
  return c.success ? c.data : null;
}

/**
 * W-01 지출 카드 묶기(20 W-01 5i): [묶음, 줄들](줄이 있는 묶음만, 줄 순서는 그대로) + 묶음 없는 줄(맨 아래).
 * 금액 소계는 부르는 쪽이 줄 금액을 더함.
 *
 * 묶음 차례는 **그 묶음 첫 줄이 나온 차례**다(2026-12-16 사용자 결정 “주거 생활비 등 대분류끼리도 순서
 * 바꿀 수 있으면 좋을 듯”). 줄 차례(`split_line.sort`)에서 바로 나오는 값이라 묶음 차례를 담을 열을 따로
 * 두지 않는다 — W-01 순서 바꾸기가 묶음을 통째로 옮기면 그 묶음 줄들이 블록째 앞뒤로 간다.
 * 예전에는 `SPEND_CATEGORIES` 고정 차례였다
 */
export function groupSpendLines<T extends { kind: string; category?: string | null }>(
  lines: readonly T[],
): { groups: { category: SpendCategory; lines: T[] }[]; rest: T[] } {
  const groups: { category: SpendCategory; lines: T[] }[] = [];
  for (const l of lines) {
    const category = spendCategoryOf(l);
    if (category === null) continue;
    const g = groups.find((x) => x.category === category);
    if (g) g.lines.push(l);
    else groups.push({ category, lines: [l] });
  }
  return { groups, rest: lines.filter((l) => spendCategoryOf(l) === null) };
}
