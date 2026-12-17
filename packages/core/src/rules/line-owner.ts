// 줄 주인(‘누구 몫’, ADR 0011 결정 4 → ADR 0015, docs/spec/08·06). 서버와 같은 결과(표 테스트):
// pay_line_mine(월급날 확인), split_line_set_owner(지출 줄 누구 몫 바꾸기).
// 마이그레이션 20270112090000_joint_only_step1.sql + 20270209090000_edit_any_owner.sql.
// 주인 = split_line.user_id / goal.owner_user_id, null = ‘같이’.
// 2026-12-17 사용자 결정(ADR 0015, “수정은 누구나, 확인은 각자”): 고치기는 공간 구성원이면 누구나(줄 금액·이름·
// 누구 몫·지우기, 저금 설정 모두). ‘누구 몫’은 이제 고치기를 막지 않는 표시일 뿐이다. 오직 월급날 확인(pay_line_mine)만
// 사람별로 남는다(‘같이’ 줄은 사람마다 자기 몫을 확인). lineOwnerOk는 pay_line_mine이 쓰는 ‘확인은 각자’ 규칙으로 남긴다.

import type { SplitKind } from './salary-split';
import type { Won } from '../money';

/** 누구 몫: 같이(주인 없음) / 나 / 상대 */
export type LineOwnerSide = 'together' | 'me' | 'partner';

/**
 * 주인 없음(같이) 또는 나. 이제 고치기에는 쓰지 않고(고치기는 누구나, ADR 0015),
 * 월급날 확인(payLineMine)의 ‘확인은 각자’ 규칙으로만 남는다 = 서버 pay_line_mine의 같은 조각.
 */
export const lineOwnerOk = (owner: string | null | undefined, me: string): boolean =>
  owner == null || owner === me;

/** 보는 사람 기준 누구 몫 */
export const lineOwnerSide = (owner: string | null | undefined, me: string): LineOwnerSide =>
  owner == null ? 'together' : owner === me ? 'me' : 'partner';

/**
 * 줄 금액·이름·누구 몫·설정·지우기(서버 split_line_set·split_line_delete·split_lines_configure·save_split).
 * 2026-12-17(ADR 0015): 공간 구성원이면 누구나 고친다 — 늘 true. 서버도 공간 구성원만 확인하고 주인 검사를 뺐다.
 */
export const splitLineEditable = (_line: { user_id?: string | null }, _me: string): boolean => true;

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
 * 달성 뒤 선택·그만 모음·삭제·수입 나눠 넣기.
 * 2026-12-17(ADR 0015): 공간 구성원이면 누구나 고친다 — 늘 true(서버도 주인 검사를 뺐다).
 */
export const savingEditable = (_goal: { owner_user_id: string | null }, _me: string): boolean => true;

/**
 * 누구 몫을 바꿀 수 있는 줄: 지출 줄(직접 추가 줄, split_line_set_owner는 kind custom만)과 저축·투자 줄(goal 주인).
 * 용돈 줄은 사람마다 1줄이라 못 바꿈.
 * 2026-12-17(ADR 0015): 주인 검사를 뺐다 — 공간 구성원이면 누구 몫도 누구나 바꾼다(종류 조건만 남음).
 */
export function ownerChangeable(line: { kind: SplitKind; user_id?: string | null }, _me: string) {
  return line.kind === 'custom' || line.kind === 'saving';
}

/**
 * ‘누구 몫’ 고르기를 보이는가: 연결된 두 사람만. 미합류·혼자 쓰기는 숨기고 ‘같이’로 저장(ADR 0011 결정 4).
 * 해제 대기 중은 고치기 자체가 막힘(서버 unlink_pending)
 */
export const ownerChoiceShown = (coupleState: string | null | undefined): boolean =>
  coupleState === 'connected';

/**
 * ‘추천값으로 다시 채우기’(W-01, core recommendSplit)에서 금액을 그대로 둘 줄.
 * 2026-12-17(ADR 0015): 고치기가 누구나 가능해져 ‘남의 몫이라 못 건드리는 줄’이 없다 — 그대로 둘 줄도 없다(keep 빈 값).
 * (서명은 그대로 두어 부르는 쪽을 바꾸지 않는다)
 */
export function refillLocks(
  _lines: readonly {
    kind: SplitKind;
    amount: Won;
    user_id?: string | null;
    goal_id?: string | null;
  }[],
  _me: string,
): { keep: Record<string, Won> } {
  return { keep: {} };
}

// ── ‘같이’ 줄의 사람별 금액(2026-12-07 ADR 0013) ─────────────────────────
// `split_line.amount`는 총액(둘의 합)이고 `starter_amount`가 시작한 사람(공간을 만든 사람) 몫이다.
// 합류한 사람 몫 = `amount − starter_amount`. 주인 있는 줄은 이 칸을 쓰지 않고 주인이 전액을 낸다.
// 서버는 마이그레이션 20270125090000_shared_line_amounts.sql의 `pay_line_shares`가 같은 결과를 낸다.

/** 사람별 금액을 읽는 데 필요한 줄 */
export interface ShareLine {
  amount: Won;
  user_id?: string | null;
  starter_amount?: Won | null;
}

/** 보는 사람 기준 누가 얼마를 내는지 */
export interface LineShares {
  /** 내 몫 */
  mine: Won;
  /** 상대 몫 */
  partner: Won;
}

/** 내가 공간을 시작한 사람인가(`couple_space.created_by`) */
const iAmStarter = (me: string, starterId: string | null | undefined): boolean =>
  starterId != null && starterId === me;

/**
 * ‘같이’ 줄의 사람별 금액. 주인 있는 줄은 null(주인 혼자 내므로 나눌 몫이 없다).
 * `starter_amount`가 비어 있으면 절반(서버 기본값과 같음, 홀수 원은 시작한 사람이 적은 쪽)
 */
export function lineShares(
  line: ShareLine,
  o: { me: string; starterId: string | null | undefined },
): LineShares | null {
  if (line.user_id != null) return null;
  return shared(line, o);
}

/** 주인 없는 줄의 사람별 몫(위 lineShares의 몸통, 주인 검사 없이) */
function shared(
  line: ShareLine,
  o: { me: string; starterId: string | null | undefined },
): LineShares {
  const starter = line.starter_amount ?? Math.floor(line.amount / 2);
  const joiner = line.amount - starter;
  return iAmStarter(o.me, o.starterId)
    ? { mine: starter, partner: joiner }
    : { mine: joiner, partner: starter };
}

/**
 * 이 줄에서 그 사람이 낼 금액: 주인 있는 줄은 주인이 전액(남은 0원), ‘같이’ 줄은 사람별 몫.
 * 월급날 확인 줄(W-02)의 `planned`와 같은 값이다
 */
export function lineAmountMine(
  line: ShareLine,
  o: { me: string; starterId: string | null | undefined },
): Won {
  if (line.user_id != null) return line.user_id === o.me ? line.amount : 0;
  return shared(line, o).mine;
}

/**
 * 내 몫·상대 몫 두 칸을 서버에 보낼 값으로: 총액과 시작한 사람 몫(`split_line_set`의 `p_amount`·`p_starter`).
 * 둘 다 양쪽 금액을 고칠 수 있으므로 보는 사람이 누구든 같은 줄이 나온다(ADR 0013 결정 4)
 */
export function sharesToSave(
  v: LineShares,
  o: { me: string; starterId: string | null | undefined },
): { amount: Won; starter: Won } {
  return {
    amount: v.mine + v.partner,
    starter: iAmStarter(o.me, o.starterId) ? v.mine : v.partner,
  };
}

/**
 * 사람별 미계획 금액 = 그 사람 월급 − 그 사람이 낼 금액 합. 음수면 그 사람 몫이 자기 월급을 넘음.
 * 둘의 합을 보는 `leftover`(salary-split)는 그대로 쓰고, 이것은 사람별로 볼 때만 쓴다
 */
export function leftoverMine(
  income: Won,
  lines: readonly ShareLine[],
  o: { me: string; starterId: string | null | undefined },
): Won {
  return income - lines.reduce((s, l) => s + lineAmountMine(l, o), 0);
}
