import {
  MoneyInPeriodSchema,
  MoneyInPutSchema,
  MoneyInRowSchema,
  type MoneyInPeriod,
  type MoneyInRowResponse,
} from '@sweetwo/core';
import { AuthCallError } from './auth';
import { supabase } from './client';

// 수입 적기(W-20·W-20a, H-13, 07 6장, 서버 20261203090000_v22_saving_together 계약 5·6).

const fail = (e: { message?: string } | null) => {
  if (e) throw new AuthCallError(e.message?.includes('fetch') ? 'network' : 'unknown');
};

export type MoneyInKind = MoneyInRowResponse['kind'];

/** 기록을 못 함: 금액 범위, 오늘 뒤 날짜, 나눠 넣은 합이 들어온 금액보다 큼, 넣을 수 없는 저금 */
export class MoneyInBlocked extends Error {
  constructor(readonly reason: 'bad_amount' | 'future_date' | 'over' | 'not_owner' | 'not_found') {
    super(reason);
  }
}
const failMoney = (e: { message?: string } | null) => {
  for (const r of ['bad_amount', 'future_date', 'over', 'not_owner', 'not_found'] as const)
    if (e?.message?.includes(r)) throw new MoneyInBlocked(r);
  fail(e);
};

/** 내(공개 ‘모두’면 상대 것도, RLS) 돈 들어온 기록. 최근 받은 날부터 */
export async function fetchMoneyIns(limit = 100): Promise<MoneyInRowResponse[]> {
  const { data, error } = await supabase()
    .from('money_in')
    .select('*')
    .is('deleted_at', null)
    .order('received_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit);
  fail(error);
  return (data ?? []).map((r) => MoneyInRowSchema.parse(r));
}

/** 입력일 범위 내 직접 추가한 수입의 사람별 합. RLS가 볼 수 있는 기록만 반환한다. */
export async function fetchAdditionalIncome(from: string, to: string): Promise<Record<string, number>> {
  const totals: Record<string, number> = {};
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase()
      .from('money_in')
      .select('owner_user_id, amount')
      .eq('source', 'manual')
      .is('deleted_at', null)
      .gte('received_on', from)
      .lte('received_on', to)
      .order('id')
      .range(offset, offset + pageSize - 1);
    fail(error);
    const rows = data ?? [];
    for (const row of rows) {
      totals[row.owner_user_id] = (totals[row.owner_user_id] ?? 0) + row.amount;
    }
    if (rows.length < pageSize) return totals;
  }
}

/** 기록마다 저금에 나눠 넣은 금액 합(내가 볼 수 있는 goal_move_public, W-20b). money_in id → 합 */
export async function fetchMoneyInPuts(): Promise<Record<string, number>> {
  const { data, error } = await supabase()
    .from('goal_move_public')
    .select('money_in_id, amount')
    .not('money_in_id', 'is', null);
  fail(error);
  const out: Record<string, number> = {};
  for (const r of (data ?? []).map((x) => MoneyInPutSchema.parse(x)))
    if (r.money_in_id) out[r.money_in_id] = (out[r.money_in_id] ?? 0) + r.amount;
  return out;
}

/** W-20 기록(log_money_in). receivedOn 생략 = 오늘(KST). 새 기록 id */
export async function logMoneyIn(o: {
  amount: number;
  receivedOn?: string;
  kind?: MoneyInKind;
  /** 사람이 붙인 이름(2026-12-17 ‘직접 정하기’로 만든 기록만. 종류 칩 기록은 없음) */
  name?: string;
}): Promise<string> {
  const { data, error } = await supabase().rpc('log_money_in', {
    p_amount: o.amount,
    p_received_on: o.receivedOn,
    p_kind: o.kind,
    p_name: o.name,
  });
  failMoney(error);
  if (typeof data !== 'string') throw new AuthCallError('unknown');
  return data;
}

/** 받은 날·금액·종류 고치기(money_in_set). 나눠 넣은 합보다 적게는 못 줄임(bad_amount) */
export async function updateMoneyIn(
  id: string,
  o: {
    amount?: number;
    receivedOn?: string;
    kind?: MoneyInKind;
    /** 이름(2026-12-17). null을 주면 지움(종류 칩으로 바꿀 때) */
    name?: string | null;
  },
) {
  const { error } = await supabase().rpc('money_in_set', {
    p_id: id,
    p_amount: o.amount,
    p_received_on: o.receivedOn,
    p_kind: o.kind,
    p_name: o.name ?? undefined,
    p_clear_name: o.name === null ? true : undefined,
  });
  failMoney(error);
}

/**
 * W-02 수입 카드 기본값(월급)을 고쳐 저장(set_payday_income, 20261225090000, 2026-11-20): 그 사이클 자동 월급 기록을 내 금액으로 즉시 넣고
 * auto_income_at을 찍음(0원이면 기록 없이 찍기만). 이미 찍혀 있으면(확인했거나 한 번 저장) 아무것도 안 하고 null. 새 기록 id
 */
export async function setPaydayIncome(checklist: string, amount: number): Promise<string | null> {
  const { data, error } = await supabase().rpc('set_payday_income', {
    p_checklist: checklist,
    p_amount: amount,
  });
  failMoney(error);
  return typeof data === 'string' ? data : null;
}

/** 지우기(나눠 넣은 것도 지움) */
export async function deleteMoneyIn(id: string) {
  const { error } = await supabase().rpc('money_in_delete', { p_id: id });
  failMoney(error);
}

/** 지운 기록 되살리기(money_in_restore, 같이 지운 나눠 넣은 금액도, W-20b ‘되돌리기’) */
export async function restoreMoneyIn(id: string) {
  const { error } = await supabase().rpc('money_in_restore', { p_id: id });
  failMoney(error);
}

/** W-20a 저금에 나눠 넣기(distribute_money_in). 0원 줄은 건너뜀. 넣은 저금 수 */
export async function distributeMoneyIn(
  id: string,
  items: { goalId: string; amount: number }[],
): Promise<number> {
  const { data, error } = await supabase().rpc('distribute_money_in', {
    p_money_in: id,
    p_items: items.map((i) => ({ goal_id: i.goalId, amount: i.amount })),
  });
  failMoney(error);
  return typeof data === 'number' ? data : 0;
}

/** 날짜 없는 사람의 기간(money_in_period, core moneyInPeriod와 같은 값). today 생략 = 오늘(KST) */
export async function fetchMoneyInPeriod(today?: string): Promise<MoneyInPeriod> {
  const { data, error } = await supabase().rpc('money_in_period', { p_today: today });
  fail(error);
  return MoneyInPeriodSchema.parse(data);
}

/** 수입 적기 신호(Realtime money_in) */
export function subscribeMoneyIns(spaceId: string, on: () => void) {
  const ch = supabase()
    .channel(`money_in:${spaceId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'money_in', filter: `space_id=eq.${spaceId}` },
      () => on(),
    )
    .subscribe();
  return () => {
    void supabase().removeChannel(ch);
  };
}
