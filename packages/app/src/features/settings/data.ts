import { useSkeletonHold } from '@sweetwo/ui';
import { fetchMe, fetchPartner, fetchSpace, fetchTrash, qk } from '@sweetwo/api';
import { coupleOf } from '@sweetwo/core';
import { useQuery, type QueryClient } from '@tanstack/react-query';

// 설정 화면 공통 값: 나, 공간, 파트너, 두 사람 이름
export function useSettingsData() {
  const me = useQuery({ queryKey: qk.me, queryFn: fetchMe });
  const space = useQuery({ queryKey: qk.space, queryFn: fetchSpace });
  const partner = useQuery({ queryKey: qk.partner, queryFn: fetchPartner });
  // 뼈대는 한 번 그리면 0.4초 유지(2026-12-08 사용자 결정, ui useSkeletonHold)
  const loading = useSkeletonHold(me.isLoading || space.isLoading || partner.isLoading);
  const c = me.data && space.data ? coupleOf(me.data, space.data, partner.data ?? null) : null;
  return {
    loading,
    me: me.data ?? null,
    space: space.data ?? null,
    partner: partner.data ?? null,
    c,
    /** 불러오지 못함(빈 화면 대신 다시 시도 안내, 2026-11-03) */
    failed: me.isError || space.isError,
    retry: () => [me, space, partner].forEach((q) => void q.refetch()),
  };
}

/**
 * 화면을 지우지 않는 로딩(2026-12-08, shared/screen-load.ts)이 미리 받아 둘 것.
 * **화면이 처음 그릴 때 기다리는 것과 같아야** 뼈대 없이 바로 내용이 나온다.
 */
// S-10 설정 홈·설정 하위(위 `useSettingsData`가 기다리는 셋)
export const settingsData = (qc: QueryClient) => [
  qc.ensureQueryData({ queryKey: qk.me, queryFn: fetchMe }),
  qc.ensureQueryData({ queryKey: qk.space, queryFn: fetchSpace }),
  qc.ensureQueryData({ queryKey: qk.partner, queryFn: fetchPartner }),
];
// S-21 휴지통(설정 공통 + 휴지통 목록)
export const trashData = (qc: QueryClient) => [
  ...settingsData(qc),
  qc.ensureQueryData({ queryKey: qk.trash, queryFn: fetchTrash }),
];
