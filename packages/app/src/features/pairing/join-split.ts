import { completeJoin, type JoinContext, type Me, type SplitLineSettings } from '@sweetwo/api';
import {
  dateToYm,
  jointRefill,
  lineOwnerOk,
  type SavingPlanItem,
  type SplitLineDraft,
} from '@sweetwo/core';
import { track } from '../../shared/analytics';
import type { JoinData } from './data';

type Joint = NonNullable<JoinContext['joint']>;
type Line = SplitLineDraft & SplitLineSettings;
type Snap = {
  me: Pick<Me, 'id' | 'monthly_income'> | null;
  /** 지금 공동 월급 계획 줄, 버전, 저금 항목(join_context) */
  joint: Joint | null;
};

const toDraftLines = (rows: Joint['lines']): SplitLineDraft[] =>
  rows
    // 옛 보내기·같이 쓰는 통장 줄은 서버가 받지 않음(2026-11-30 ADR 0011)
    .filter((l) => l.kind !== 'send' && l.kind !== 'shared_account')
    .map((l) => ({
      kind: l.kind,
      amount: l.amount,
      goalId: l.goal_id ?? undefined,
      userId: l.user_id ?? undefined,
      name: l.name ?? undefined,
    }));
const toItems = (rows: Joint['items']): SavingPlanItem[] =>
  rows.map((g) => ({
    id: g.id,
    target: g.target,
    saved: g.saved,
    deadline: g.deadline ? dateToYm(g.deadline) : null,
  }));

/**
 * 합류한 사람이 넘길 줄(18 ‘파트너 합류 v3’, 06 3-2): core jointRefill(있던 줄 그대로, 늘어난 수입을
 * 저금 줄 순서대로 월 필요액까지. 2026-12-01 사용자 결정: 합류한 사람 용돈 줄은 만들지 않음).
 * 서버 complete_join은 넘긴 줄만 같은 줄을 덮거나 더함.
 * 남의 몫 저축·투자 줄(시작한 사람이 주인)은 금액을 바꾸지 않음(서버가 not_owner로 거절, core lineOwnerOk)
 */
export function joinDraft(x: Snap) {
  const me = x.me;
  if (!me) return null;
  const current = x.joint ? toDraftLines(x.joint.lines) : [];
  const items = x.joint ? toItems(x.joint.items) : [];
  const ownerOf = new Map(
    current.filter((l) => l.kind === 'saving' && l.goalId).map((l) => [l.goalId, l.userId]),
  );
  const refilled = jointRefill({
    lines: current,
    income: me.monthly_income ?? 0,
    items: items.filter((it) => lineOwnerOk(ownerOf.get(it.id), me.id)),
  });
  const lines: Line[] = refilled;
  return { lines, current, version: x.joint?.version };
}

/**
 * 합류 마치기(2026-11-03, 온보딩 ADR 0005처럼 월급 계획 화면 없이 추천으로 저장). 2026-11-11 D1: 이 순간 공간에 들어감.
 * 시작한 사람이 아직 온보딩 중이면(월급 계획 없음) 합류만(홈 대기). 그 사이 공동 월급 계획이 바뀌었으면 다시 계산해 한 번 더.
 * 합류 중이 아니면(취소, 기한 지남) 'ended'
 */
export async function finishJoin(d: JoinData) {
  for (let i = 0; i < 2; i++) {
    const { me, ctx } = await d.refetch();
    if (!ctx || !me) return 'ended' as const;
    const event = {
      hours_since_invite: null,
      mid_cycle: ctx.has_plan,
      // 혼자 쓰던 기록이 있던 사람(온보딩을 마친 적 있음)은 P-02a로 옮겨 옴
      moved_records: !!me.onboarding_done_at && !ctx.member,
    };
    let r: 'ok' | 'split_changed';
    if (!ctx.has_plan) r = await completeJoin();
    else {
      const draft = joinDraft({ me, joint: ctx.joint });
      if (!draft) return 'ok' as const;
      r = await completeJoin(draft.lines, draft.version);
    }
    if (r !== 'split_changed') {
      track('partner_joined', event);
      return r;
    }
  }
  return 'split_changed' as const;
}
