import type { Asset, PartnerAssetSum } from '@sweetwo/api';
import { assetGroupsOf, type AssetSide } from '@sweetwo/core';

/** 종류(묶음) 하나의 줄(23 F-01 한 장 목록, 2026-11-30): 합계 = 내가 볼 수 있는 항목 + 파트너 ‘총액만’ 합계 */
export interface AssetGroupSummary {
  key: string;
  name: string;
  /** 내가 볼 수 있는 항목(내 ‘숨기기’ 포함, 2026-11-13 H3) */
  rows: Asset[];
  /** 파트너 ‘총액만 보여 주기’ 묶음 합계 줄(서버가 거른 값, 파트너 ‘숨기기’는 없음) */
  partner: PartnerAssetSum | undefined;
  total: number;
  count: number;
}

/**
 * 한 쪽(자산/부채)의 종류별 합계. 순서는 F-03a 묶음 순서 그대로, 항목도 파트너 합계도 없는 종류는 뺌.
 * F-02 종류 목록(`/assets/items?grp=`)도 같은 값을 써서 F-01 줄 금액과 목록 합계가 늘 같음
 */
export function assetGroupSummaries(
  items: readonly Asset[],
  sums: readonly PartnerAssetSum[],
  side: AssetSide,
): AssetGroupSummary[] {
  return assetGroupsOf(side)
    .map((g) => {
      const rows = items.filter((a) => a.side === side && a.grp === g.key);
      const partner = sums.find((s) => s.side === side && s.grp === g.key);
      return {
        key: g.key,
        name: g.name,
        rows,
        partner,
        total: rows.reduce((t, a) => t + a.amount, 0) + (partner?.total ?? 0),
        count: rows.length + (partner?.n ?? 0),
      };
    })
    .filter((x) => x.rows.length > 0 || x.partner !== undefined);
}

/** 폴더(side) 열기 주소(F-02 폴더 열기, 2026-12-20 ‘폴더’ 재구성): F-01 폴더 카드를 누르면 그 side 전체 */
export const assetSidePath = (side: AssetSide) => `/assets/items?side=${side}`;

/** 주소의 side가 자산인지 부채인지(없거나 모르는 값이면 null → F-01로) */
export function assetSideOf(side: string | null): AssetSide | null {
  return side === 'asset' || side === 'debt' ? side : null;
}

/** 옛 종류 목록 주소(F-02, 2026-11-30 한 장 목록에서 종류 줄을 누르던 옛 주소). F-04 ‹ 되돌아갈 side 주소로 넘김용 */
export const assetGroupPath = (grp: string) => `/assets/items?grp=${encodeURIComponent(grp)}`;

/** 주소의 grp가 어느 쪽 어느 묶음인지(없거나 모르는 값이면 null → F-01로). 옛 `?grp=`를 side로 되돌릴 때 side를 얻는 데 씀 */
export function assetGroupOf(
  grp: string | null,
): { side: AssetSide; key: string; name: string } | null {
  if (!grp) return null;
  for (const side of ['asset', 'debt'] as const) {
    const g = assetGroupsOf(side).find((x) => x.key === grp);
    if (g) return { side, key: g.key, name: g.name };
  }
  return null;
}
