import {
  fetchAssetKindNames,
  fetchAssets,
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
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { netWorthOf, useAssetRealtime } from '../frame';
import { copy } from './copy';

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
  const all = [me, space, partner, assets, sums, history];
  const c = me.data && space.data ? coupleOf(me.data, space.data, partner.data ?? null) : null;
  const items = assets.data ?? [];
  // 2026-11-13 v2.2 평가금액 기준(net). 2026-11-30 ‘원금으로 보기’ 전환은 없앰(늘 평가금액)
  const nw = netWorthOf(items, sums.data ?? []);
  return {
    loading: all.some((q) => q.isLoading),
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
      [qk.assets, qk.partnerAssetSums, qk.netWorthHistory].map((k) =>
        qc.invalidateQueries({ queryKey: k }),
      ),
    );
}

/** 명의 이름: 공동 / 내 닉네임 / 파트너(2026-12-01 사용자 결정, ‘반반’은 월급 줄 주인만). 합류 전 대신 입력은 파트너 + ‘대신 입력’ */
export function ownerOf(a: Asset, d: Pick<AssetsData, 'me' | 'couple'>) {
  if (a.owner === 'joint') return { name: copy.joint, proxy: false };
  if (a.owner_user_id === d.me?.id) return { name: d.couple?.myName ?? '', proxy: false };
  return { name: partnerLabel(d.couple?.partnerName), proxy: a.owner_user_id === null };
}

/** 내가 고칠 수 있는지(서버 규칙과 같음: 공동, 내 명의, 합류 전 내가 대신 입력한 것) */
export const canEdit = (a: Asset, myId: string | undefined) =>
  a.owner === 'joint' ||
  a.owner_user_id === myId ||
  (a.owner === 'person' && a.owner_user_id === null && a.created_by === myId);
