/**
 * 지출 칩 그림 키 표(2026-12-14, docs/spec/20 ‘W-01e 지출 칩 표’, Illustrations.md ‘나중 과제’ 12번).
 * W-01e 지출 추가 1단계 이름 칩 53개마다 하나. 칩 code(앱 copy `spendChipGroups`의 code) → 그림 키.
 * 키 = 파일 이름(`packages/ui/src/assets/illustrations/<키>.webp`), 파일이 없으면 그 자리를 그리지 않음(`Illustration` null).
 * 쓰는 곳: W-01e 1단계 칩 안 20px(`hg-chip__art`, W-11 저축·투자 칩과 같은 자리). 저축·투자 그림 표는 `next-saving.ts` `SAVING_ART`.
 * 칩 이름과 묶음은 앱 copy가 정하고, 여기는 code → 키만 둔다(‘직접 정하기’로 입력한 이름은 그림 없음)
 */
export const SPEND_ART = {
  // 생활비
  food: 'spend-food',
  eat_out: 'spend-eat-out',
  cafe: 'spend-cafe',
  household: 'spend-household',
  clothes: 'spend-clothes',
  cosmetics: 'spend-cosmetics',
  beauty: 'spend-beauty',
  hospital: 'spend-hospital',
  self_dev: 'spend-self-dev',
  exercise: 'spend-exercise',
  date: 'spend-date',
  delivery: 'spend-delivery',
  snack: 'spend-snack',
  drink: 'spend-drink',
  pharmacy: 'spend-pharmacy',
  laundry: 'spend-laundry',
  phone: 'spend-phone',
  internet: 'spend-internet',
  tv: 'spend-tv',
  subscription: 'spend-ott', // ‘OTT 구독’(code는 예전 그대로)
  app_sub: 'spend-app-sub',
  rental: 'spend-rental',
  // 주거
  rent: 'spend-rent',
  maintenance: 'spend-maintenance',
  utility: 'spend-utility',
  jeonse_interest: 'spend-jeonse-interest',
  loan: 'spend-mortgage', // ‘주택담보대출 상환’(code는 예전 그대로)
  electric: 'spend-electric',
  gas: 'spend-gas',
  water: 'spend-water',
  // 교통
  transport: 'spend-transit', // ‘대중교통비’
  fuel: 'spend-fuel',
  parking: 'spend-parking',
  car_insurance: 'spend-car-insurance',
  car_loan: 'spend-car-loan',
  taxi: 'spend-taxi',
  toll: 'spend-toll',
  car_tax: 'spend-car-tax',
  car_fix: 'spend-car-repair', // ‘정비’
  // 가족
  parents: 'spend-parents',
  child_edu: 'spend-child-edu',
  baby_goods: 'spend-baby-goods',
  pet: 'spend-pet',
  family_event: 'spend-family-event',
  academy: 'spend-academy',
  care: 'spend-care',
  postpartum: 'spend-postpartum',
  // 금융
  insurance: 'spend-insurance',
  credit_loan: 'spend-credit-loan',
  student_loan: 'spend-student-loan',
  tax: 'spend-tax',
  card_installment: 'spend-card-installment',
  interest: 'spend-interest',
} as const satisfies Record<string, `spend-${string}`>;

export type SpendChipCode = keyof typeof SPEND_ART;
export type SpendArtKey = (typeof SPEND_ART)[SpendChipCode];
export const SPEND_ART_KEYS: readonly SpendArtKey[] = Object.values(SPEND_ART);

/** 칩 code → 그림 키. 표에 없는 code(예전 묶음 칩 등)는 undefined(그림 없이 이름만) */
export function spendArtKey(code: string): SpendArtKey | undefined {
  return Object.hasOwn(SPEND_ART, code) ? SPEND_ART[code as SpendChipCode] : undefined;
}
