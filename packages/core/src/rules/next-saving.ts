import { addDays, daysBetween } from '../date';
import type { Won } from '../money';
import { deadlineDay } from './saving-item';

// 저축·투자 종류 칩과 다음 저축·투자 권유(docs/spec/19 ‘이름 칩 표’, 20 W-11a·W-12b, G4).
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
/**
 * 저축·투자 이름 칩(docs/spec/19 ‘이름 칩 표’). 2026-12-09 사용자 결정: W-11 1단계에서 실제로 고르는
 * 저축·투자 **종류** 6개만 남김(예전 생활·집·가족·취미·결혼 묶음 칩 45개와 두 사람 사이별 ‘추천’ 칩은 없앰).
 * 무엇을 위해 모으는지(여행·내 집 마련 …)는 ‘직접 정하기’ 이름 시트에서 이름으로 쓴다
 */
export const SAVING_KINDS = ['lump', 'installment', 'invest', 'stock', 'gold', 'pension'] as const;
export type SavingChip = (typeof SAVING_KINDS)[number];

/** W-11 1단계 ‘어떤 저축·투자예요?’ 칩과 W-12b 다음 저축·투자 권유 칩(같은 6개, 표 순서) */
export const savingKinds = (): readonly SavingChip[] => SAVING_KINDS;

/**
 * 저축·투자 그림 키 표(2026-11-26 사용자 결정, docs/spec/19 H-10 ‘그림 자리’, Illustrations.md ‘나중 과제’ 11번).
 * 종류 칩마다 하나 + 직접 정한 이름은 공통 키 하나(2026-12-09: 칩 6개 + 공통 1개).
 * 키 = 파일 이름(`packages/ui/src/assets/illustrations/<키>.webp`).
 * 파일이 없으면 그 자리를 그리지 않음(`Illustration` null). 쓰는 곳: 홈 H-10 같이 모으기 칸 왼쪽 40px, W-11 1단계 칩 안 20px,
 * W-12b 선택지 문구 앞 36px(2026-12-11 7장 들어옴, Illustrations.md 11번)
 */
/** 저축·투자 그림 키(= 파일 이름). ui `ChoiceCards` `icon`도 이 타입을 받음(W-12b) */
export type SavingArtKey = `saving-${SavingChip | 'custom'}`;
export const SAVING_ART: Record<SavingChip, SavingArtKey> = {
  lump: 'saving-lump',
  installment: 'saving-installment',
  invest: 'saving-invest',
  stock: 'saving-stock',
  gold: 'saving-gold',
  pension: 'saving-pension',
};
/** 직접 정한 이름(종류 칩으로 고르지 않은 저축·투자) */
export const SAVING_ART_CUSTOM: SavingArtKey = 'saving-custom';
export const SAVING_ART_KEYS = [...Object.values(SAVING_ART), SAVING_ART_CUSTOM] as const;

/**
 * 저축·투자 이름 → 그림 키. 저금은 칩 코드를 저장하지 않고(goal.template은 늘 'custom') 칩으로 고르면
 * 이름이 칩 이름 그대로라, 이름이 종류 칩 6개 이름 중 하나와 똑같을 때만 그 칩 그림이고 나머지는 모두 공통 키.
 * 2026-12-09 사용자 결정: 예전 칩 표(여행·내 집 마련 …)·예전 이름 별칭으로 그림을 붙이던 것은 없앰.
 * 칩 이름은 앱 copy가 정하므로 인자로 받음
 */
export function savingArtKey(name: string, chipNames: Record<SavingChip, string>): SavingArtKey {
  const chip = savingKindByName(name, chipNames);
  return chip ? SAVING_ART[chip] : SAVING_ART_CUSTOM;
}

/**
 * 큰 자리용 저축·투자 그림 키(2026-12-14 사용자 결정, W-12 달성 축하 DoneMark 96px).
 * 칩 그림(120px 파일)은 큰 자리에 해상도가 모자라 같은 그림을 큰 그림 기준(288px + @2x 192px)으로 따로 둠.
 * 키 = 칩 그림 키 + `-lg`(Illustrations.md 1번 표, 파일 7장. `saving-custom-lg`만 다크 파일 있음)
 */
export type SavingArtLargeKey = `${SavingArtKey}-lg`;
export const savingArtLargeKey = (key: SavingArtKey): SavingArtLargeKey => `${key}-lg`;

/**
 * 이름이 종류 칩 6개 이름 중 하나와 앞뒤 공백을 빼고 완전히 같으면 그 칩, 아니면 null.
 * W-11 ‘직접 정하기’ 이름 시트는 이 이름을 막고 칩에서 고르게 한다(2026-12-09 사용자 결정, 앱 입력 검사만)
 */
export function savingKindByName(
  name: string,
  chipNames: Record<SavingChip, string>,
): SavingChip | null {
  const n = name.trim();
  return SAVING_KINDS.find((c) => chipNames[c] === n) ?? null;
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

/**
 * W-12b 선택지(20): 기한 지남이면 맨 위 ‘기한 새로 정하기’, 그다음 종류 칩 6개 + ‘직접 정할게요’.
 * 2026-12-09: 두 사람 사이별 ‘추천’ 칩을 없애 W-11 1단계와 같은 6개
 */
export function nextSavingOptions(
  reason: 'achieved' | 'deadline',
): ('redeadline' | SavingChip | 'custom')[] {
  return [...(reason === 'deadline' ? (['redeadline'] as const) : []), ...SAVING_KINDS, 'custom'];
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
