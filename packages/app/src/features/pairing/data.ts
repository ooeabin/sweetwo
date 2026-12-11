import { fetchJoinContext, fetchMe, qk, updateMe, updateSpace } from '@sweetwo/api';
import { useQuery } from '@tanstack/react-query';

/**
 * 합류 흐름 데이터(18). 2026-11-11 D1: 합류를 마치기 전에는 공간 구성원이 아니라 공간 데이터를 직접 못 읽음.
 * 필요한 것(시작한 사람 호칭, 월급 계획이 있는지, 대신 입력한 내 명의 항목, 공동 월급 계획)은 join_context로만.
 */
export function useJoinData() {
  const me = useQuery({ queryKey: qk.me, queryFn: fetchMe });
  const ctx = useQuery({ queryKey: qk.joinContext, queryFn: fetchJoinContext, retry: 1 });
  const ready = !me.isLoading && !ctx.isLoading;
  const c = ctx.data ?? null;
  return {
    ready,
    me: me.data ?? null,
    ctx: c,
    /** 합류 중이 아님(시작한 사람이 초대를 취소했거나 잡아 둔 24시간이 지남) */
    ended: ready && !ctx.isError && !c,
    error: ctx.isError,
    /** 시작한 사람 호칭(없으면 빈 글자, 문구가 ‘파트너’로 바꿈) */
    starterName: c?.starter_nickname ?? '',
    // 합류 뒤 ‘대기’는 없다(2026-12-11 사용자 결정): 월급 계획이 아직 없어도 합류를 마치면 바로 홈이고
    // 첫 템플릿은 둘 중 누구나 W-02 빈 상태에서 만든다(ADR 0013). 월급 계획 유무는 join-split의 has_plan만 본다
    refetch: async () => {
      const [m, x] = await Promise.all([me.refetch(), ctx.refetch()]);
      if (x.isError) throw x.error;
      return { me: m.data ?? null, ctx: x.data ?? null };
    },
  };
}
export type JoinData = ReturnType<typeof useJoinData>;

export const saveMe = updateMe;
export const saveSpace = updateSpace;

