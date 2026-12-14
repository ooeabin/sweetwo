/**
 * 수입 칩 그림 키 표(2026-12-14, docs/spec/20 W-20 ‘수입 칩 그림’, Illustrations.md ‘나중 과제’ 13번).
 * W-20 수입 입력하기 칩 7개마다 하나. 칩 key(앱 copy `moneyInChips`의 key) → 그림 키.
 * 종류(kind)가 아니라 칩 key로 잇는다: ‘프리랜스’와 ‘부업’은 둘 다 종류 work지만 그림은 따로(노트북, 상자).
 * 키 = 파일 이름(`packages/ui/src/assets/illustrations/<키>.webp`), 파일이 없으면 그 자리를 그리지 않음(`Illustration` null).
 * 쓰는 곳: W-20 칩 안 20px(`hg-chip__art`, W-01e 지출 칩·W-11 저축·투자 칩과 같은 자리). 지출 칩 그림 표는 `spend-art.ts` `SPEND_ART`.
 */
export const INCOME_ART = {
  salary: 'income-salary', // 서류 가방
  bonus: 'income-bonus', // 선물 상자
  family: 'income-family', // 복주머니
  freelance: 'income-freelance', // 노트북
  side_job: 'income-side-job', // 택배 상자
  refund: 'income-refund', // +₩ 알약
  etc: 'income-etc', // 동전 지갑
} as const satisfies Record<string, `income-${string}`>;

export type IncomeChipKey = keyof typeof INCOME_ART;
export type IncomeArtKey = (typeof INCOME_ART)[IncomeChipKey];
export const INCOME_ART_KEYS: readonly IncomeArtKey[] = Object.values(INCOME_ART);

/** 칩 key → 그림 키. 표에 없는 key는 undefined(그림 없이 이름만) */
export function incomeArtKey(key: string): IncomeArtKey | undefined {
  return Object.hasOwn(INCOME_ART, key) ? INCOME_ART[key as IncomeChipKey] : undefined;
}
