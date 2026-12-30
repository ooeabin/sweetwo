import {
  fetchAssetKindNames,
  fetchAssets,
  fetchRankPair,
  fetchRankViewed,
  fetchMe,
  fetchNetWorthHistory,
  fetchPartner,
  fetchPartnerAssetSums,
  fetchSpace,
  qk,
  type Asset,
} from '@sweetwo/api';
import {
  assetGroupsOf,
  coupleOf,
  partnerLabel,
  withKindNames,
  type AssetSide,
} from '@sweetwo/core';
import { useSkeletonHold } from '@sweetwo/ui';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { netWorthOf, useAssetRealtime } from '../frame';
import { copy } from './copy';

/**
 * 화면을 지우지 않는 로딩(2026-12-08, shared/screen-load.ts)이 미리 받아 둘 것.
 * **F-01이 처음 그릴 때 기다리는 것(아래 `all`)과 같아야** 뼈대 없이 바로 내용이 나온다.
 */
export const assetsData = (qc: QueryClient) => [
  qc.ensureQueryData({ queryKey: qk.me, queryFn: fetchMe }),
  qc.ensureQueryData({ queryKey: qk.space, queryFn: fetchSpace }),
  qc.ensureQueryData({ queryKey: qk.partner, queryFn: fetchPartner }),
  qc.ensureQueryData({ queryKey: qk.assets, queryFn: fetchAssets }),
  qc.ensureQueryData({ queryKey: qk.partnerAssetSums, queryFn: fetchPartnerAssetSums }),
  qc.ensureQueryData({ queryKey: qk.netWorthHistory, queryFn: () => fetchNetWorthHistory(120) }),
];

/** F-08 자산 순위가 처음 그릴 때 기다리는 것(순자산 + 순위 결과 + 본 적 있나) */
export const rankData = (qc: QueryClient) => [
  ...assetsData(qc),
  qc.ensureQueryData({ queryKey: qk.rankPair, queryFn: fetchRankPair }),
  qc.ensureQueryData({ queryKey: qk.rankViewed, queryFn: fetchRankViewed }),
];

// 자산 관리 데이터. 공개 범위는 서버가 거른 값만 온다(행 = 내가 볼 수 있는 것, 파트너 합계만 = 묶음 합계)
export function useAssetsData() {
  const me = useQuery({ queryKey: qk.me, queryFn: fetchMe });
  const space = useQuery({ queryKey: qk.space, queryFn: fetchSpace });
  const partner = useQuery({ queryKey: qk.partner, queryFn: fetchPartner });
  const assets = useQuery({ queryKey: qk.assets, queryFn: fetchAssets });
  const sums = useQuery({ queryKey: qk.partnerAssetSums, queryFn: fetchPartnerAssetSums });
  const history = useQuery({
    queryKey: qk.netWorthHistory,
    queryFn: () => fetchNetWorthHistory(120),
  });
  // 2026-11-12 S8-19 안 쓰던 저금 항목·통장·투자 원칙 쿼리를 뺌(불러오기 기다림에서도). S8-06 상대가 고치면 바로 다시 읽음
  useAssetRealtime(space.data?.id);
  // 자산이 바뀌어 다시 받으면(직접 고침·상대 Realtime) 서버가 숨김 뒤 지운 저장 순위(rank_net·배지)와
  // 순위 결과도 다시 읽는다. 처음 받을 때는 건너뜀
  const seenAt = useRef<number | null>(null);
  const qc = useQueryClient();
  useEffect(() => {
    const at = assets.dataUpdatedAt;
    if (!at) return;
    if (seenAt.current !== null && seenAt.current !== at)
      for (const k of [qk.me, qk.rankPair]) void qc.invalidateQueries({ queryKey: k });
    seenAt.current = at;
  }, [assets.dataUpdatedAt, qc]);
  const all = [me, space, partner, assets, sums, history];
  const hold = useSkeletonHold(all.some((q) => q.isLoading));
  const c = me.data && space.data ? coupleOf(me.data, space.data, partner.data ?? null) : null;
  const items = assets.data ?? [];
  // 2026-11-13 v2.2 평가금액 기준(net). 2026-11-30 ‘원금으로 보기’ 전환은 없앰(늘 평가금액)
  const nw = netWorthOf(items, sums.data ?? []);
  return {
    // 뼈대는 한 번 그리면 0.4초 유지(2026-12-08 사용자 결정, ui useSkeletonHold): 떴다 사라지는 깜빡임 없음
    loading: hold,
    failed: [me, space, assets, sums].some((q) => q.isError),
    retry: () => all.forEach((q) => void q.refetch()),
    me: me.data ?? null,
    space: space.data ?? null,
    partnerProfile: partner.data ?? null,
    couple: c,
    items,
    sums: sums.data ?? [],
    nw,
    history: history.data ?? [],
  };
}
export type AssetsData = ReturnType<typeof useAssetsData>;

/** F-03a 그룹·세부 항목 칩(AD-19 항목 이름 목록을 입힘). 못 받으면 기본 칩 그대로 */
export function useAssetGroups(side: AssetSide) {
  const names = useQuery({
    queryKey: qk.assetKindNames,
    queryFn: fetchAssetKindNames,
    staleTime: 10 * 60_000,
  });
  return withKindNames(assetGroupsOf(side), names.data ?? []);
}

export function useRefreshAssets() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      // qk.me·순위: 숨김으로 바뀌면 서버가 저장 순위(rank_net·배지)를 지우므로 옛 값이 남지 않게
      [qk.assets, qk.partnerAssetSums, qk.netWorthHistory, qk.me, qk.rankPair].map((k) =>
        qc.invalidateQueries({ queryKey: k }),
      ),
    );
}

/**
 * 명의 이름: 공동 / 내 닉네임 / 파트너(2026-12-01 사용자 결정, ‘반반’은 월급 줄 주인만).
 * 2026-12-07 사용자 결정(ADR 0013): 합류 전 ‘대신 입력’ 꼬리표는 없앴다(그 상태가 앱에 없음)
 */
export function ownerOf(a: Asset, d: Pick<AssetsData, 'me' | 'couple'>) {
  if (a.owner === 'joint') return { name: copy.joint };
  if (a.owner_user_id === d.me?.id) return { name: d.couple?.myName ?? '' };
  return { name: partnerLabel(d.couple?.partnerName) };
}

/** 내가 고칠 수 있는지(서버 규칙과 같음: 공동, 내 명의, 합류 전 내가 대신 입력한 것) */
export const canEdit = (a: Asset, myId: string | undefined) =>
  a.owner === 'joint' ||
  a.owner_user_id === myId ||
  (a.owner === 'person' && a.owner_user_id === null && a.created_by === myId);
