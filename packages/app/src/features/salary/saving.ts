import type { Goal, PayCheckLine } from '@sweetwo/api';
import {
  fetchChecklistsEnsured,
  fetchGoals,
  fetchGoalSaved,
  fetchMe,
  fetchSpace,
  fetchSplits,
  qk,
} from '@sweetwo/api';
import type { QueryClient } from '@tanstack/react-query';
import {
  dateToYm,
  leftover,
  savingBar,
  savingEta,
  savingLate,
  savingNeed,
  savingPct,
  savingState,
  todayKst,
  type SavingState,
  type YearMonth,
} from '@sweetwo/core';
import { track } from '../../shared/analytics';
import {
  useChecklists,
  useGoalSaved,
  useGoals,
  useMe,
  usePartner,
  useSpace,
  useSplits,
} from './data';

// 저금 항목 화면 값(docs/spec/20-salary-plan.md ‘저금 항목’, W-10, 홈 H-02, ADR 0007).
// 행은 goal(space_goals), 모은 금액은 서버 goal_saved_sums(체크한 저금 합), 매달 금액은 그 항목 월급 계획 줄,
// 이번 달 줄은 이번 사이클 체크리스트. 계산은 core(savingPct·savingNeed·savingEta)만 부른다.

export type SavingOwner = 'mine' | 'partner' | 'ours';

export interface SavingItem {
  goal: Goal;
  /** 모은 금액 = 체크한 저금 합 */
  saved: number;
  /** 매달 금액 = 월급 계획의 이 항목 줄(그만 모음이면 0) */
  monthly: number;
  /** 월급 계획의 이 항목 줄 id(없으면 그만 모은 저금). W-10 ⋯ ‘그만 모으기’가 씀(2026-12-04) */
  lineId: string | undefined;
  state: SavingState;
  target: number | null;
  deadline: YearMonth | null;
  /** 진행률(목표 금액이 없으면 null) */
  pct: number | null;
  /** 막대 채움(모은 금액이 있으면 최소 2%) */
  bar: number;
  /** 월 필요액(목표 금액과 기한이 있을 때만) */
  need: number | null;
  /** 예상 달성 월 */
  eta: YearMonth | null;
  /** 기한보다 늦어지는 개월(월 필요액 > 매달 금액일 때만) */
  late: number | null;
  owner: SavingOwner;
  /** 주인 이름(주인 있는 저금, 줄 이름 앞) */
  ownerName: string;
  /**
   * 고칠 수 있음(해제 대기와 상관없이): ‘같이’ 저금과 내 몫 저금(2026-11-30 ADR 0011 줄 주인, 서버 goal RLS와 같음)
   */
  mayEdit: boolean;
  /** 지금 고칠 수 있음 = mayEdit이고 연결 해제 대기가 아님 */
  canEdit: boolean;
  /** 이번 사이클 이 항목 줄 */
  thisMonth: PayCheckLine | undefined;
}

/** 저금 항목 줄 순서(홈 H-02, W-01 접힌 목록): 내 것 → 파트너 것 → 우리 둘 것, 묶음 안은 만든 순서 */
const RANK: Record<SavingOwner, number> = { mine: 0, partner: 1, ours: 2 };

/**
 * 화면을 지우지 않는 로딩(2026-12-08, shared/screen-load.ts)이 미리 받아 둘 것.
 * **아래 `useSavingItems`가 기다리는 것과 같아야** 뼈대 없이 바로 내용이 나온다.
 */
export const savingItemData = (qc: QueryClient) => [
  qc.ensureQueryData({ queryKey: qk.me, queryFn: fetchMe }),
  qc.ensureQueryData({ queryKey: qk.space, queryFn: fetchSpace }),
  qc.ensureQueryData({ queryKey: qk.goals, queryFn: fetchGoals }),
  qc.ensureQueryData({ queryKey: qk.splits, queryFn: fetchSplits }),
  qc.ensureQueryData({ queryKey: qk.goalSaved, queryFn: fetchGoalSaved }),
  qc.ensureQueryData({
    queryKey: qk.checklists(todayKst()),
    queryFn: () => fetchChecklistsEnsured(todayKst()),
  }),
];

export function useSavingItems() {
  const me = useMe();
  const space = useSpace();
  const partner = usePartner();
  const goals = useGoals();
  const splits = useSplits();
  const lists = useChecklists();
  const saved = useGoalSaved();
  const all = [me, space, goals, splits, lists, saved];
  const loading = all.some((q) => q.isLoading);
  /** 저금 항목을 다시 받는 중(방금 추가한 항목이 아직 목록에 없을 수 있음) */
  const fetching = goals.isFetching;
  const failed = [me, space, goals].some((q) => q.isError);
  const retry = () => [...all, partner].forEach((q) => void q.refetch());
  if (!me.data || !space.data || !goals.data)
    return { loading, failed, retry, ready: false as const };

  const meId = me.data.id;
  const myName = me.data.nickname ?? '';
  const partnerName = partner.data?.nickname ?? space.data.partner_nickname ?? '';
  const joined =
    space.data.couple_state === 'connected' || space.data.couple_state === 'unlink_pending';
  const pending = space.data.couple_state === 'unlink_pending';
  const splitLines = (splits.data ?? []).flatMap((s) => s.split_line);
  const lines = (lists.data ?? []).flatMap((c) => c.pay_check_line);

  const item = (g: Goal): SavingItem => {
    const s = saved.data?.[g.id] ?? 0;
    const target = g.target_amount;
    const deadline = g.deadline ? dateToYm(g.deadline) : null;
    // 매달 금액: 공동 월급 계획 줄
    const myLines = splitLines.filter((l) => l.kind === 'saving' && l.goal_id === g.id);
    const monthly = myLines.reduce((t, l) => t + l.amount, 0);
    const owner: SavingOwner =
      g.owner_user_id === null ? 'ours' : g.owner_user_id === meId ? 'mine' : 'partner';
    return {
      goal: g,
      saved: s,
      monthly,
      lineId: myLines[0]?.id,
      state: savingState(g),
      target,
      deadline,
      pct: savingPct(s, target),
      bar: savingBar(s, target),
      need: savingNeed({ target, saved: s, deadline }),
      eta: savingEta({ target, saved: s }, monthly),
      late: savingLate({ target, saved: s, deadline }, monthly),
      owner,
      ownerName: owner === 'partner' ? partnerName : owner === 'mine' ? myName : '',
      // 2026-12-17(ADR 0015): ‘누구 몫’은 표시일 뿐 — 공간 구성원이면 누구나 고친다(해제 대기 중만 막음)
      mayEdit: true,
      canEdit: !pending,
      thisMonth: lines.find((l) => l.kind === 'saving' && l.goal_id === g.id),
    };
  };

  const items = goals.data
    .filter((g) => !g.deleted_at)
    .map(item)
    .sort(
      (a, b) =>
        RANK[a.owner] - RANK[b.owner] ||
        a.goal.priority - b.goal.priority ||
        (a.goal.created_at < b.goal.created_at ? -1 : 1),
    );
  return {
    loading,
    /** 모은 금액(goal_saved)을 처음 받는 중(홈이 0원을 먼저 보이지 않게, 2026-11-14 R7) */
    savedLoading: saved.isLoading,
    failed,
    retry,
    fetching,
    ready: true as const,
    meId,
    myName,
    partnerName,
    joined,
    pending,
    space: space.data,
    /** 그만 모은 것 빼고 */
    live: items.filter((i) => i.state !== 'closed'),
    closed: items.filter((i) => i.state === 'closed'),
    byId: (id: string) => items.find((i) => i.goal.id === id),
    /** 홈 H-02: 목표 금액이 있는 모으는 중·달성 항목 */
    withTarget: items.filter((i) => i.state !== 'closed' && i.target !== null),
  };
}
export type SavingModel = Extract<ReturnType<typeof useSavingItems>, { ready: true }>;

/**
 * 같이 쓰는 저금을 고침(32 4-6 shared_item_changed goal, 2026-11-12 S7-16): 연결된 커플일 때(2026-11-30 늘 공동 월급 계획,
 * 모든 저금이 둘이 보는 것). 추가(W-11), 이름·목표 금액·기한(W-10a), 지우기(W-10), 달성 뒤 선택(W-12a)
 */
export function trackSharedGoal(m: { joined: boolean } | null | undefined) {
  if (m?.joined) track('shared_item_changed', { item_type: 'goal', linked: true });
}

/**
 * 첫 저금 빈 줄(2026-11-09, 20 ‘첫 저금’, 19 H-03): 공간에 저금이 없으면 체크리스트 저금 묶음에
 * “+ 저금 추가 (여유 자금 {n})” → W-11. 공동 월급 계획의 저금(그만 모은 것 빼고)을 셈(2026-11-30 늘 공동, ADR 0011:
 * ‘파트너 저금에 같이 모을까요?’ 권유는 없앰). 월급 계획이 없거나 해제 대기면 없음.
 */
export function useFirstSaving():
  | { show: false }
  | {
      show: true;
      left: number;
    } {
  const d = useSavingItems();
  const splits = useSplits();
  const me = useMe();
  const partner = usePartner();
  if (!d.ready || !splits.data || !me.data) return { show: false };
  const mine = splits.data.find((x) => x.owner_user_id === null);
  if (!mine || d.pending) return { show: false };
  if (d.live.length > 0) return { show: false };
  const income = (me.data.monthly_income ?? 0) + (partner.data?.monthly_income ?? 0);
  const left = Math.max(
    leftover(
      income,
      mine.split_line.map((l) => ({ amount: l.amount, kind: l.kind })),
    ),
    0,
  );
  return { show: true, left };
}
