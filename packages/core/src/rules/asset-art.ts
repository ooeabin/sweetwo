import type { AssetSide } from './asset';

/**
 * 자산·부채 대분류 그림 키 표(2026-12-18 사용자 결정 ‘대분류에만 그림’, docs/spec/23 ‘자산·부채 대분류 그림’,
 * Illustrations.md ‘나중 과제’ 14번). 칩(F-03 칩 표)에는 그림을 두지 않고 글자만, 대분류가 보이는 자리에만 그림 하나.
 * 대분류 = 칩 표 묶음(`ASSET_CHIP_GROUPS` key) 14개. 키 = 파일 이름(`packages/ui/src/assets/illustrations/<키>.webp`),
 * 파일이 없으면 그 자리를 그리지 않음(`Illustration` null).
 * 쓰는 곳: F-01 종류별 합계 줄 앞 칸(Lead 32px), F-02 종류 목록 묶음 머리 제목 앞 20px, F-03 칩 ‘더 보기’ 묶음 제목 앞 20px.
 */
export const ASSET_ART = {
  // 자산
  cash: 'asset-cash', // 갈색 가죽 지갑
  deposit: 'asset-deposit', // 회색 금고
  subscription: 'asset-subscription', // 아파트 한 동
  invest: 'asset-invest', // 초록 상승 꺾은선
  pension: 'asset-pension', // 금색 모래시계
  insurance: 'asset-insurance', // 빨강·크림 구명 튜브
  real_estate: 'asset-realestate', // 파란 지붕 2층집
  car: 'asset-car', // 빨간 자동차
  etc: 'asset-etc', // 연보라 퍼즐 조각
  // 부채
  housing_loan: 'debt-house', // 금색 집 열쇠
  credit: 'debt-credit', // 신용 점수 계기판
  installment: 'debt-installment', // 크라프트 쇼핑백
  student: 'debt-student', // 리본 묶은 졸업장
  other_loan: 'debt-etc', // 금색 저울
} as const satisfies Record<string, `${'asset' | 'debt'}-${string}`>;

export type AssetArtGroup = keyof typeof ASSET_ART;
export type AssetArtKey = (typeof ASSET_ART)[AssetArtGroup];
export const ASSET_ART_KEYS: readonly AssetArtKey[] = Object.values(ASSET_ART);

/** 칩 표 묶음 key → 그림 키. 표에 없는 key는 undefined(그림 없이 글자만) */
export function assetChipGroupArt(groupKey: string): AssetArtKey | undefined {
  return Object.hasOwn(ASSET_ART, groupKey) ? ASSET_ART[groupKey as AssetArtGroup] : undefined;
}

/**
 * 저장한 묶음(`asset.grp`, assetGroups 14개)과 세부 종류(`kind`) → 대분류 그림 키.
 * 칩 표 묶음과 저장 묶음이 다른 곳만 따로 잇는다: 자산 ‘기타’(etc) 안 자동차(kind car)는 ‘차’ 그림,
 * 부채 ‘개인 간’(personal)은 칩 표에서 부채 ‘기타’ 묶음이라 같은 그림. 모르는 묶음은 그쪽 ‘기타’.
 * kind 없이 묶음 줄(F-01 종류별 합계)만 그릴 때는 묶음 그림(etc → 퍼즐).
 */
export function assetArtKey(o: {
  side: AssetSide;
  grp: string;
  kind?: string | null;
}): AssetArtKey {
  if (o.grp === 'etc' && o.kind === 'car') return ASSET_ART.car;
  if (o.grp === 'personal') return ASSET_ART.other_loan;
  const art = assetChipGroupArt(o.grp);
  if (art && art.startsWith(o.side === 'debt' ? 'debt-' : 'asset-')) return art;
  return o.side === 'debt' ? ASSET_ART.other_loan : ASSET_ART.etc;
}
