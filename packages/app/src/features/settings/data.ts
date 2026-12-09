import { useSkeletonHold } from '@sweetwo/ui';
import { fetchMe, fetchPartner, fetchSpace, qk } from '@sweetwo/api';
import { coupleOf } from '@sweetwo/core';
import { useQuery } from '@tanstack/react-query';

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
