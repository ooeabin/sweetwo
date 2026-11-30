// 줄 주인(‘누구 몫’, ADR 0011 결정 4, docs/spec/08 v3 5장·06 v3). 서버와 같은 결과(표 테스트):
// line_owner_ok·allowance_editable(줄 고치기), pay_line_mine(월급날 확인), goal_editable(저금 고치기),
// split_line_set_owner(지출 줄 누구 몫 바꾸기). 마이그레이션 20270112090000_joint_only_step1.sql 계약 3·8.
// 주인 = split_line.user_id / goal.owner_user_id, null = ‘같이’. 모든 줄은 둘 다 보고, 주인 있는 줄은 주인만 고친다.

import type { SplitKind } from './salary-split';
import type { Won } from '../money';

/** 누구 몫: 같이(주인 없음) / 나 / 상대 */
export type LineOwnerSide = 'together' | 'me' | 'partner';

/** 주인 없음(같이) 또는 나 = 서버 line_owner_ok(owner) = allowance_editable(space, owner) */
export const lineOwnerOk = (owner: string | null | undefined, me: string): boolean =>
  owner == null || owner === me;

/** 보는 사람 기준 누구 몫 */
export const lineOwnerSide = (owner: string | null | undefined, me: string): LineOwnerSide =>
  owner == null ? 'together' : owner === me ? 'me' : 'partner';

/**
 * 줄 금액·이름·누구 몫·설정·지우기(서버 split_line_set·split_line_delete·split_lines_configure·save_split의 not_owner).
 * 용돈·지출·저축·투자 줄 모두 같은 규칙(예전 관리하는 사람 예외 없음)
 */
export const splitLineEditable = (line: { user_id?: string | null }, me: string): boolean =>
  lineOwnerOk(line.user_id, me);

/**
 * 월급날 확인(체크·풀기·건너뛰기, confirm_payday가 체크하는 줄) = 서버 pay_line_mine(kind, user, owner, space, uid).
 * checklistOwner = 확인 목록 주인(pay_checklist.owner_user_id, 옛 각자 목록만 값이 있음). 있으면 그 사람만,
 * 없으면(공동 목록) 줄 주인이 없거나 나일 때
 */
export function payLineMine(
  line: { user_id?: string | null },
  checklistOwner: string | null | undefined,
  me: string,
): boolean {
  if (checklistOwner != null) return checklistOwner === me;
  return lineOwnerOk(line.user_id, me);
}

/**
 * 저금(저금 항목) 고치기 = 서버 goal_editable·saving_item_editable·goal 고치기 RLS: 목표 금액·기한·이름·바로잡기·
 * 달성 뒤 선택·그만 모음·삭제·수입 나눠 넣기. 주인 있는 저금은 주인만(2026-11-12 D1 ‘누구나 고침’은 없앰)
 */
export const savingEditable = (goal: { owner_user_id: string | null }, me: string): boolean =>
  lineOwnerOk(goal.owner_user_id, me);

/**
 * 누구 몫을 바꿀 수 있는 줄: 지출 줄(직접 추가 줄, split_line_set_owner는 kind custom만)과 저축·투자 줄(goal 주인).
 * 용돈 줄은 사람마다 1줄이라 못 바꿈. 주인 있는 줄은 주인만 바꿈
 */
export function ownerChangeable(line: { kind: SplitKind; user_id?: string | null }, me: string) {
  if (line.kind !== 'custom' && line.kind !== 'saving') return false;
  return lineOwnerOk(line.user_id, me);
}

/**
 * ‘누구 몫’ 고르기를 보이는가: 연결된 두 사람만. 미합류·혼자 쓰기는 숨기고 ‘같이’로 저장(ADR 0011 결정 4).
 * 해제 대기 중은 고치기 자체가 막힘(서버 unlink_pending)
 */
export const ownerChoiceShown = (coupleState: string | null | undefined): boolean =>
  coupleState === 'connected';

/**
 * ‘추천값으로 다시 채우기’(W-01, core recommendSplit)에서 금액을 그대로 둘 줄 = 남의 몫 줄.
 * 서버는 남의 몫 줄 금액이 바뀌면 not_owner로 거절하므로 추천값이 건드리지 않음.
 * keep = 남의 몫 저축·투자 줄(goal id → 지금 금액), allowance = 남의 용돈 줄(사람 id → 지금 금액),
 * custom = 남의 몫 지출 줄 이름(직접 추가 줄은 원래 금액 그대로라 표시만)
 */
export function refillLocks(
  lines: readonly {
    kind: SplitKind;
    amount: Won;
    user_id?: string | null;
    goal_id?: string | null;
  }[],
  me: string,
): { keep: Record<string, Won>; allowance: Record<string, Won> } {
  const keep: Record<string, Won> = {};
  const allowance: Record<string, Won> = {};
  for (const l of lines) {
    if (lineOwnerOk(l.user_id, me)) continue;
    if (l.kind === 'saving' && l.goal_id) keep[l.goal_id] = l.amount;
    if (l.kind === 'allowance' && l.user_id) allowance[l.user_id] = l.amount;
  }
  return { keep, allowance };
}
