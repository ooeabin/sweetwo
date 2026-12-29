import {
  SavingNoteRowSchema,
  savingItemId,
  type PickArtKey,
  type SavingNoteRow,
} from '@sweetwo/core';
import { AuthCallError } from './auth';
import { supabase } from './client';

// 저금 항목(docs/spec/20-salary-plan.md ‘저금 항목’, W-10·W-10a, ADR 0007). 행은 goal 테이블(space_goals()로 읽음).
// 추가·그만 모으기는 RPC로만, 이름·휴지통은 updateGoal로 바로.
// 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’: 목표 금액·기한·이미 모은 금액과 달성 생태계
// (achieve_goal·saving_item_keep·unkeep·retarget, W-12 계열)는 모두 없앴다.

const fail = (e: { message?: string } | null) => {
  if (e) throw new AuthCallError(e.message?.includes('fetch') ? 'network' : 'unknown');
};

/** 해제 대기 중이거나 월급 계획이 없어 추가할 수 없음, 남의 몫이라 못 고침(not_owner, ADR 0011) */
export class SavingItemBlocked extends Error {
  constructor(readonly reason: 'unlink_pending' | 'no_split' | 'not_owner' | 'duplicate_name') {
    super(reason);
  }
}

/**
 * W-11 저장: 저금 항목 + 공동 월급 계획 저축·투자 묶음 맨 아래 줄(매달 금액) + 이번 사이클 체크리스트 줄. 새 항목 id.
 * owner = 누구 몫(ADR 0011 결정 4, 없거나 null = 같이, 나·상대 id). 같은 공간 사람이 아니면 서버 bad_owner
 */
export async function addSavingItem(o: {
  name: string;
  monthly: number;
  owner?: string | null;
  /** 저축·투자 메모 한 줄(40자, 2026-12-03) */
  memo?: string;
  /**
   * 줄을 넣을 템플릿(2026-12-16: 저축·투자 줄은 템플릿마다 따로라 **만든 템플릿에만** 줄이 생긴다).
   * 없으면 예전처럼 이번 달 쓰는 템플릿
   */
  split?: string;
  /** 직접 정하기 아이콘(2026-12-18, core `savingPickArt` 키). 없으면 null = 이름으로 그림을 찾음 */
  art?: PickArtKey;
}): Promise<string> {
  const { data, error } = await supabase().rpc('add_saving_item', {
    p_name: o.name,
    p_monthly: o.monthly,
    p_owner: o.owner ?? undefined,
    p_memo: o.memo,
    p_split: o.split,
    p_art: o.art,
  });
  if (error?.message?.includes('unlink_pending')) throw new SavingItemBlocked('unlink_pending');
  if (error?.message?.includes('no_split')) throw new SavingItemBlocked('no_split');
  // 2026-12-16: 같은 이름이 이미 있음(서버 트리거 goal_name_unique). 앱도 저장 전에 먼저 막지만 서버가 마지막 문
  if (error?.message?.includes('duplicate_name')) throw new SavingItemBlocked('duplicate_name');
  fail(error);
  const id = savingItemId.safeParse(data);
  if (!id.success) throw new AuthCallError('unknown');
  return id.data;
}

/**
 * 저축·투자 누구 몫 바꾸기(goal.owner_user_id, ADR 0011 결정 4): 같이 → 사람, 내 것 → 같이·상대. 남의 것은 RLS로 안 바뀜.
 * 저금 줄·이번 사이클 확인 안 한 줄 주인은 서버 트리거가 맞춤(goal_owner_lines)
 */
export async function setSavingOwner(id: string, owner: string | null) {
  const { data, error } = await supabase()
    .from('goal')
    .update({ owner_user_id: owner })
    .eq('id', id)
    .select('id');
  if (error?.message?.includes('not_owner')) throw new SavingItemBlocked('not_owner');
  fail(error);
  if (!data?.length) throw new SavingItemBlocked('not_owner');
}

/** ‘그만 모을게요’(W-10): 월급 계획에서 줄을 빼고 기록만 남김 */
export async function stopSavingItem(id: string) {
  const { error } = await supabase().rpc('saving_item_stop', { p_goal: id });
  fail(error);
}

/** ‘그만할게요’ 되돌리기: 다시 모으는 중(줄은 그만두기 전 금액으로) */
export async function reopenSavingItem(id: string) {
  const { error } = await supabase().rpc('saving_item_reopen', { p_goal: id });
  fail(error);
}

// ─────────────────────────── v2.2 바로잡기·잔액 맞추기·사용할 곳 메모(06 4-2, 서버 20261203090000_v22_saving_together) ───────────────────────────

export type SavingReasonCode = 'fix' | 'used' | 'interest' | 'reconcile' | 'note_paid' | 'custom';

/** 모은 금액을 못 바꿈: 고칠 수 없는 저금, 해제 대기, 0원 아래, 금액 범위, 이미 낸 메모 */
export class SavingAdjustBlocked extends Error {
  constructor(
    readonly reason:
      | 'not_owner'
      | 'unlink_pending'
      | 'below_zero'
      | 'bad_amount'
      | 'already_paid'
      | 'no_goal'
      | 'not_found',
  ) {
    super(reason);
  }
}
const failAdjust = (e: { message?: string } | null) => {
  for (const r of [
    'not_owner',
    'unlink_pending',
    'below_zero',
    'bad_amount',
    'already_paid',
    'no_goal',
    'not_found',
  ] as const)
    if (e?.message?.includes(r)) throw new SavingAdjustBlocked(r);
  fail(e);
};

// 2026-12-17 사용자 결정 ‘모은 금액 개념 자체 없애기’: 바로잡기(W-10b)·잔액 맞추기(W-10c)·돈 움직임(goal_move)
// 읽기는 모두 없앴다. 저축·투자에 쌓인 금액이라는 것이 없다.

/** 사용할 곳 메모(W-14). 저금 하나의 메모, 기한 순 */
export async function fetchSavingNotes(o: { goalId: string }): Promise<SavingNoteRow[]> {
  const { data, error } = await supabase()
    .from('saving_note')
    .select('*')
    .is('deleted_at', null)
    .eq('goal_id', o.goalId)
    .order('due_on', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true });
  fail(error);
  return (data ?? []).map((r) => SavingNoteRowSchema.parse(r));
}

/** 다가오는 안 낸 메모(홈 띠 14번, H-12, 캘린더). from~to = KST 날짜 */
export async function fetchUpcomingNotes(from: string, to: string): Promise<SavingNoteRow[]> {
  const { data, error } = await supabase()
    .from('saving_note')
    .select('*')
    .is('deleted_at', null)
    .eq('paid', false)
    .gte('due_on', from)
    .lte('due_on', to)
    .order('due_on', { ascending: true });
  fail(error);
  return (data ?? []).map((r) => SavingNoteRowSchema.parse(r));
}

/** 메모 추가(W-14a). spaceId 필요(열 권한 insert). 새 메모 id */
export async function addSavingNote(o: {
  spaceId: string;
  goalId: string;
  name: string;
  amount: number | null;
  dueOn: string | null;
}): Promise<string> {
  const { data, error } = await supabase()
    .from('saving_note')
    .insert({
      space_id: o.spaceId,
      goal_id: o.goalId,
      name: o.name,
      amount: o.amount,
      due_on: o.dueOn,
    })
    .select('id')
    .single();
  fail(error);
  if (!data) throw new AuthCallError('unknown');
  return data.id;
}

/** 메모 고치기·지우기(deleted_at) */
export async function updateSavingNote(
  id: string,
  patch: { name?: string; amount?: number | null; dueOn?: string | null; deleted?: boolean },
) {
  const { error } = await supabase()
    .from('saving_note')
    .update({
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.amount !== undefined ? { amount: patch.amount } : {}),
      ...(patch.dueOn !== undefined ? { due_on: patch.dueOn } : {}),
      ...(patch.deleted !== undefined
        ? { deleted_at: patch.deleted ? new Date().toISOString() : null }
        : {}),
    })
    .eq('id', id);
  fail(error);
}

/**
 * W-14 ‘냈어요’(mark_note_paid): 메모를 ‘냈음’으로 표시만 한다.
 * 2026-12-17 사용자 결정 ‘모은 금액 없애기’: 금액을 빼지 않는다(뺄 금액이라는 것이 없다)
 */
export async function markNotePaid(id: string) {
  const { error } = await supabase().rpc('mark_note_paid', { p_note: id, p_subtract: false });
  failAdjust(error);
}

/** 냈어요 되돌리기(unpay_saving_note): 메모를 안 냄으로 */
export async function unpaySavingNote(id: string) {
  const { error } = await supabase().rpc('unpay_saving_note', { p_note: id });
  failAdjust(error);
}

/** 사용할 곳 메모 신호(Realtime saving_note, 서버 발행이 있어야 옴) */
export function subscribeSavingNotes(spaceId: string, on: () => void) {
  const ch = supabase()
    .channel(`saving_note:${spaceId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'saving_note', filter: `space_id=eq.${spaceId}` },
      () => on(),
    )
    .subscribe();
  return () => {
    void supabase().removeChannel(ch);
  };
}
