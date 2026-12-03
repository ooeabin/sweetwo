import { addDays, daysBetween } from '../date';
import type { Won } from '../money';
import { deadlineDay } from './saving-item';

// 저금 이름 칩과 다음 저금 권유(docs/spec/19 ‘이름 칩 표’, 20 W-11a·W-12b, G4).
// 칩은 코드만 돌려주고 이름(“결혼 비용” 등)은 앱 copy가 정함.

/**
 * DB enum 값 그대로(지우지 않음). 앱 선택지는 married/engaged/dating 3지선다(2026-11-30 사용자 결정:
 * ‘같이 살아요’ living_together는 ‘연애 중이에요’ dating으로 합침, 서버도 dating으로 바꿔 저장). undecided는 옛 값
 */
export type MarriageStatus = 'married' | 'engaged' | 'undecided' | 'dating' | 'living_together';
/** 화면 규칙이 보는 두 사람 사이: living_together는 dating으로 봄 */
export type RelationStatus = Exclude<MarriageStatus, 'living_together'>;
/** O-11·S-11g 3지선다(2026-11-30) */
export const RELATIONS = ['married', 'engaged', 'dating'] as const;
export type Relation = (typeof RELATIONS)[number];
/** living_together(옛 ‘같이 살아요’)를 받으면 dating으로 */
export function normalizeMarriage(m: MarriageStatus): RelationStatus;
export function normalizeMarriage(m: MarriageStatus | null | undefined): RelationStatus | null;
export function normalizeMarriage(m: MarriageStatus | null | undefined): RelationStatus | null {
  if (m === 'living_together') return 'dating';
  return m ?? null;
}
export type SavingChip =
  | 'wedding'
  | 'newlywed_home'
  | 'honeymoon'
  | 'dowry'
  | 'emergency'
  | 'home'
  | 'travel'
  | 'car'
  | 'childcare'
  | 'retire'
  | 'moving'
  | 'appliance'
  | 'anniv_gift'
  | 'date'
  | 'lump'
  // 2026-11-27 사용자 결정: 칩 묶음 + 칩 이름은 한 가지만(‘출산·육아’ → childcare ‘육아’ + birth ‘출산’, ‘가전·가구’ → appliance ‘가전’ + furniture ‘가구’)
  | 'birth'
  | 'furniture'
  | 'child_edu'
  | 'self_dev'
  | 'family_event'
  | 'holiday'
  | 'housing_sub'
  | 'installment'
  | 'invest'
  | 'pension'
  // 2026-12-02 사용자 결정 ‘구체적인 항목’: 묶음마다 그려지는 이름으로 더함(‘스드메’는 하나씩 풀어 씀)
  | 'wedding_hall'
  | 'studio'
  | 'dress'
  | 'makeup'
  | 'jewelry'
  | 'yedan'
  | 'jeonse'
  | 'interior'
  | 'repair'
  | 'postpartum'
  | 'parents_trip'
  | 'parents_gift'
  | 'pet'
  | 'hobby'
  | 'exercise'
  | 'device'
  | 'checkup'
  | 'license'
  | 'language'
  | 'stock'
  | 'gold'
  // 2026-12-02 사용자 결정: ‘취미’를 묶음으로 빼면서 그 안 칩도 구체적으로
  | 'camping'
  | 'golf'
  | 'instrument';

/**
 * 19 ‘이름 칩 표’(H-10 빈 상태, W-11a, W-12b가 같이 씀). 두 사람 사이마다 6개(2026-11-18).
 * ‘같이 살 집’은 칩에 없음. 결혼 말(‘신혼집’ ‘신혼여행’ ‘혼수’)은 결혼 준비 중에만.
 * 연애 중의 ‘결혼 비용’은 사용자 결정(2026-11-18)이라 결혼 말 규칙의 예외로 둠.
 * 2026-11-30 ‘같이 살아요’를 ‘연애 중이에요’로 합치며 두 목록을 섞음 [확인 필요]
 */
// 2026-12-02 사용자 제보 “추천에 재테크 항목이 하나도 없다”: 사이마다 ‘적금’을 하나 더함(여섯 → 일곱)
const DATING_CHIPS: readonly SavingChip[] = [
  'travel',
  'emergency',
  'date',
  'wedding',
  'moving',
  'home',
  'installment',
];
export const SAVING_CHIPS: Record<RelationStatus, readonly SavingChip[]> = {
  engaged: ['wedding', 'newlywed_home', 'honeymoon', 'dowry', 'emergency', 'home', 'installment'],
  married: ['home', 'travel', 'emergency', 'car', 'childcare', 'retire', 'installment'],
  dating: DATING_CHIPS,
  // 옛 값 ‘아직 안 정했어요’(O-11 4지선다 전)와 안 고름: 연애 중과 같은 칩 [확인 필요]
  undecided: DATING_CHIPS,
};

export const savingChips = (m: MarriageStatus | null | undefined): readonly SavingChip[] =>
  SAVING_CHIPS[normalizeMarriage(m) ?? 'undecided'];

/**
 * W-11a 칩 묶음(2026-11-27 사용자 결정, 19 ‘이름 칩 표’): ‘추천’(위 두 사람 사이 6개) 다음 주제마다 한 묶음. 묶음 이름은 앱 copy.
 * 2026-12-02 사용자 결정 ‘대분류 한 줄’: 주제 탭이 한 줄에 들어가게 비슷한 개념을 합쳐 다섯(결혼 포함)으로 줄임.
 * ‘우리 둘’(여행·데이트 비용·기념일 선물)은 ‘큰 지출’과 개념이 겹쳐 없애고 생활·가족으로 나눠 보냈고,
 * ‘비상금’·‘노후’는 ‘재테크’에, ‘큰 지출’의 경조사·명절은 ‘가족’에 넣음
 */
export type SavingChipGroup = 'finance' | 'living' | 'house' | 'family' | 'hobby' | 'marriage';
export const SAVING_CHIP_GROUPS: readonly {
  group: SavingChipGroup;
  chips: readonly SavingChip[];
}[] = [
  // 2026-12-02 사용자 결정 ‘대분류 한 줄’·‘순서’: 재테크 → 생활 → 집 → 가족 → 취미, 결혼은 결혼 준비 중에만이라 맨 뒤.
  // 묶음은 ‘무엇을 위해 모으는지’(생활·집·가족·취미·결혼)로 나누고, 목적 없이 돈을 불리는 것만 ‘재테크’에 둔다
  // (“내 집 마련을 위한 적금이나 투자”처럼 목적이 뚜렷하면 그 목적 묶음에서 고르는 게 홈·월급 계획에서 읽기 좋음.
  //  그래서 ‘주택청약’은 재테크가 아니라 ‘집’ 묶음)
  // 2026-12-03 사용자 결정: ‘비상금’·‘노후’는 저축·투자 **종류**가 아니라 무엇을 위해 모으는지라 재테크에서 뺌
  // (W-11 1단계 칩 = 이 묶음, savingKinds). 이름 표에는 남아 있어 직접 쓰면 그림이 그대로 붙는다
  {
    group: 'finance',
    chips: ['lump', 'installment', 'invest', 'stock', 'gold', 'pension'],
  },
  {
    group: 'living',
    chips: [
      'travel',
      'date',
      'anniv_gift',
      'car',
      'self_dev',
      'license',
      'language',
      'checkup',
      'emergency',
      'retire',
    ],
  },
  {
    group: 'house',
    chips: [
      'newlywed_home',
      'home',
      'housing_sub',
      'jeonse',
      'moving',
      'interior',
      'repair',
      'appliance',
      'furniture',
    ],
  },
  {
    group: 'family',
    chips: [
      'birth',
      'postpartum',
      'childcare',
      'child_edu',
      'family_event',
      'holiday',
      'parents_trip',
      'parents_gift',
      'pet',
    ],
  },
  // 2026-12-02 사용자 결정: ‘취미’는 따로 한 묶음(생활에 섞여 있던 취미·운동·전자기기를 모으고 구체적인 칩을 더함)
  { group: 'hobby', chips: ['hobby', 'exercise', 'camping', 'golf', 'instrument', 'device'] },
  {
    group: 'marriage',
    chips: [
      'wedding',
      'wedding_hall',
      'studio',
      'dress',
      'makeup',
      'jewelry',
      'yedan',
      'honeymoon',
      'dowry',
    ],
  },
];

/**
 * W-11 1단계 ‘어떤 저축·투자예요?’ 칩(2026-12-02 사용자 결정 “대분류 다 없애고 재테크 아래 항목들만 남기는게 깔끔하겠다”):
 * 주제 묶음(결혼·집·가족·취미·생활)은 ‘무엇을 위해’라 이름을 직접 쓰는 게 자연스럽고(이름 시트 보기 “예: 여행 자금”),
 * 고르는 자리에는 저축·투자 **종류**만 둔다. 이미 쓰는 이름(여행·내 집 마련 …)을 직접 입력해도
 * 칩 표(SAVING_ART)에 있으면 그림은 그대로 붙는다.
 */
export const savingKinds = (): readonly SavingChip[] =>
  SAVING_CHIP_GROUPS.find((g) => g.group === 'finance')?.chips ?? [];

/** 칩 표 전체(묶음 순서대로 한 번씩): 직접 쓴 이름이 칩 이름과 같은지 보는 데 씀 */
export const SAVING_CHIPS_ALL: readonly SavingChip[] = SAVING_CHIP_GROUPS.flatMap((g) => g.chips);

/**
 * 결혼 말 규칙(04, CLAUDE.md ‘결혼 말’): 결혼했어요·결혼 준비 중이 아니면 ‘신혼집’ 칩을 숨김(2026-11-27).
 * ‘결혼’ 묶음(결혼 비용·신혼여행·혼수)은 2026-12-02 사용자 결정으로 **결혼 준비 중에만** 보인다
 * (“나 결혼 했는데 결혼 대분류가 뜸” — 이미 결혼한 사람에게 결혼식 비용을 모으라고 할 일이 없음).
 * ‘추천’ 6개(SAVING_CHIPS)는 표 그대로(연애 중 ‘결혼 비용’ 예외 포함).
 * 2026-12-02 사용자 결정: ‘추천’에 올라온 칩도 제 주제 묶음에 그대로 둔다(예전에는 묶음에서 뺐는데,
 * 주제로 찾는 사람에게는 ‘여행’이 ‘우리 둘’에 없는 것처럼 보였음). 빈 묶음은 없앰
 */
export function savingChipGroups(
  m: MarriageStatus | null | undefined,
): { group: SavingChipGroup; chips: SavingChip[] }[] {
  const marriage = m === 'married' || m === 'engaged';
  return SAVING_CHIP_GROUPS.filter((g) => g.group !== 'marriage' || m === 'engaged')
    .map((g) => ({
      group: g.group,
      chips: g.chips.filter((c) => marriage || c !== 'newlywed_home'),
    }))
    .filter((g) => g.chips.length > 0);
}

/**
 * 저축·투자 그림 키 표(2026-11-26 사용자 결정, docs/spec/19 H-10 ‘그림 자리’, Illustrations.md ‘나중 과제’ 11번).
 * 이름 칩마다 하나 + 직접 정한 이름은 공통 키 하나. 키 = 파일 이름(`packages/ui/src/assets/illustrations/<키>.webp`).
 * 파일이 없으면 그 자리를 그리지 않음(`Illustration` null). 지금 쓰는 곳: 홈 H-10 같이 모으기 칸 왼쪽
 */
export const SAVING_ART: Record<SavingChip, string> = {
  wedding: 'saving-wedding',
  newlywed_home: 'saving-newlywed-home',
  honeymoon: 'saving-honeymoon',
  dowry: 'saving-dowry',
  emergency: 'saving-emergency',
  home: 'saving-home',
  travel: 'saving-travel',
  car: 'saving-car',
  childcare: 'saving-childcare',
  retire: 'saving-retire',
  moving: 'saving-moving',
  appliance: 'saving-appliance',
  anniv_gift: 'saving-anniv-gift',
  date: 'saving-date',
  lump: 'saving-lump',
  birth: 'saving-birth',
  furniture: 'saving-furniture',
  child_edu: 'saving-child-edu',
  self_dev: 'saving-self-dev',
  family_event: 'saving-family-event',
  holiday: 'saving-holiday',
  housing_sub: 'saving-housing-sub',
  installment: 'saving-installment',
  invest: 'saving-invest',
  pension: 'saving-pension',
  // 2026-12-02 더한 칩
  wedding_hall: 'saving-wedding-hall',
  studio: 'saving-studio',
  dress: 'saving-dress',
  makeup: 'saving-makeup',
  jewelry: 'saving-jewelry',
  yedan: 'saving-yedan',
  jeonse: 'saving-jeonse',
  interior: 'saving-interior',
  repair: 'saving-repair',
  postpartum: 'saving-postpartum',
  parents_trip: 'saving-parents-trip',
  parents_gift: 'saving-parents-gift',
  pet: 'saving-pet',
  hobby: 'saving-hobby',
  exercise: 'saving-exercise',
  device: 'saving-device',
  checkup: 'saving-checkup',
  license: 'saving-license',
  language: 'saving-language',
  stock: 'saving-stock',
  gold: 'saving-gold',
  camping: 'saving-camping',
  golf: 'saving-golf',
  instrument: 'saving-instrument',
};
/** 직접 정한 이름(칩 이름과 다름) */
export const SAVING_ART_CUSTOM = 'saving-custom';
export const SAVING_ART_KEYS = [...Object.values(SAVING_ART), SAVING_ART_CUSTOM] as const;

/**
 * 저축·투자(또는 묶음) 이름 → 그림 키. 저금은 칩 코드를 저장하지 않아 이름이 칩 이름(앱 copy)과 같으면 그 칩,
 * 아니면 직접 정한 이름 공통 키. 칩 이름은 앱 copy가 정하므로 인자로 받음.
 * aliases = 예전 칩 이름 → 칩(2026-11-27 ‘출산·육아’ → childcare, ‘가전·가구’ → appliance: 이미 저장된 이름도 같은 그림)
 */
export function savingArtKey(
  name: string,
  chipNames: Record<SavingChip, string>,
  aliases: Readonly<Record<string, SavingChip>> = {},
): string {
  const n = name.trim();
  const chip =
    (Object.keys(chipNames) as SavingChip[]).find((c) => chipNames[c] === n) ?? aliases[n];
  return chip ? SAVING_ART[chip] : SAVING_ART_CUSTOM;
}

export interface NextSavingGoal {
  status: string;
  closed_at: string | null;
  target_amount: Won | null;
  /** 기한 'YYYY-MM'(또는 그 달 아무 날) */
  deadline: string | null;
  saved: Won;
}

/** 기한 지남(06 5-5): 기한 달 말일이 지났고 목표 금액에 못 닿음 */
export function deadlinePassed(g: NextSavingGoal, today: string): boolean {
  if (!g.deadline || g.target_amount === null || g.closed_at) return false;
  return deadlineDay(g.deadline) < today && g.saved < g.target_amount;
}

/** W-12b를 여는 까닭: 다 모음(achieved) / 기한 지남(deadline). 둘 다 아니면 null */
export function nextSavingReason(g: NextSavingGoal, today: string): 'achieved' | 'deadline' | null {
  if (g.status === 'achieved' || (g.target_amount !== null && g.saved >= g.target_amount))
    return 'achieved';
  return deadlinePassed(g, today) ? 'deadline' : null;
}

/** W-12b 선택지(20): 기한 지남이면 맨 위 ‘기한 새로 정하기’, 그다음 이름 칩 6개 + ‘직접 정할게요’ */
export function nextSavingOptions(
  reason: 'achieved' | 'deadline',
  m: MarriageStatus | null | undefined,
): ('redeadline' | SavingChip | 'custom')[] {
  return [...(reason === 'deadline' ? (['redeadline'] as const) : []), ...savingChips(m), 'custom'];
}

/** 다음 저금 띠 날 수(H-06 11번): 기한 지난 달 다음 달 1일부터 14일 */
export const NEXT_SAVING_TASK_DAYS = 14;

/** 다음 저금 띠(H-06 11번)가 열려 있나: 기한 지남이고 오늘이 기한 다음 달 1일부터 14일 안 */
export function nextSavingTaskOpen(g: NextSavingGoal, today: string): boolean {
  if (!g.deadline || !deadlinePassed(g, today)) return false;
  const from = addDays(deadlineDay(g.deadline), 1);
  const d = daysBetween(from, today);
  return d >= 0 && d < NEXT_SAVING_TASK_DAYS;
}
