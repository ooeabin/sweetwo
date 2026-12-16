import type { Database, Tables, TablesUpdate } from '@sweetwo/core';
import { AuthCallError } from './auth';
import { supabase } from './client';

// 온보딩 서버 호출. 저장은 화면을 넘길 때마다(docs/spec/12-question-pattern.md ‘자동 저장’).
export type Me = Pick<
  Tables<'app_user'>,
  | 'id'
  | 'widget_goal_id'
  | 'avatar_path'
  | 'provider'
  | 'nickname'
  | 'side'
  | 'birth_year'
  | 'birth_month'
  | 'birth_day'
  | 'employment'
  | 'space_id'
  | 'onboarding_step'
  | 'onboarding_done_at'
  | 'monthly_income'
  | 'income_variable'
  | 'payday'
  | 'payday_last'
  | 'allowance'
  | 'card_main'
  | 'other_income'
  | 'notify_email'
  | 'noti_prefs'
  | 'quiet_start'
  | 'quiet_end'
  | 'analytics_off'
  | 'rank_month'
  | 'rank_pct'
  | 'rank_net'
  // v2.2(ADR 0009): 날짜 없음, 알림 종류, 자산 공개 첫 선택(공개 단계 plan_share는 20270117090000에서 지움), 순위 동의·홈 배지, 마지막 잔액 맞추기
  | 'payday_none'
  | 'push_kinds'
  | 'asset_share_default'
  | 'rank_consent'
  | 'rank_badge_home'
  | 'last_reconciled_at'
>;
export type Space = Tables<'couple_space'>;
export type Goal = Tables<'goal'>;
export type GoalInsert = Database['public']['Tables']['goal']['Insert'];

const fail = (e: { message?: string } | null) => {
  if (e) throw new AuthCallError(e.message?.includes('fetch') ? 'network' : 'unknown');
};

export async function fetchMe(): Promise<Me | null> {
  const { data, error } = await supabase()
    .from('app_user')
    .select(
      'id, provider, nickname, side, birth_year, birth_month, birth_day, employment, space_id, onboarding_step, onboarding_done_at, monthly_income, income_variable, payday, payday_last, allowance, card_main, other_income, notify_email, noti_prefs, quiet_start, quiet_end, analytics_off, rank_month, rank_pct, rank_net, payday_none, push_kinds, asset_share_default, rank_consent, rank_badge_home, last_reconciled_at, widget_goal_id, avatar_path',
    )
    .maybeSingle();
  fail(error);
  return data;
}

export async function updateMe(
  patch: Pick<
    TablesUpdate<'app_user'>,
    | 'nickname'
    | 'side'
    | 'birth_year'
    | 'birth_month'
    | 'birth_day'
    | 'employment'
    | 'onboarding_step'
    | 'onboarding_done_at'
    | 'monthly_income'
    | 'income_variable'
    | 'payday'
    | 'payday_last'
    | 'allowance'
    | 'card_main'
    | 'notify_email'
    | 'noti_prefs'
    | 'quiet_start'
    | 'quiet_end'
    | 'analytics_off'
    | 'rank_month'
    | 'rank_pct'
    | 'rank_net'
    | 'payday_none'
    | 'push_kinds'
    | 'asset_share_default'
    | 'rank_badge_home'
    | 'widget_goal_id'
  >,
) {
  // 쓰기 앞의 내 id 읽기는 자동 다시 시도(1·2·4초)를 끔: 오프라인이면 7초 뒤에야 실패 안내가 뜨던 것(2026-11-25 구역 6 O-31)
  const { data: me, error: readError } = await supabase()
    .from('app_user')
    .select('id')
    .retry(false)
    .maybeSingle();
  fail(readError);
  if (!me) throw new AuthCallError('unknown');
  const { error } = await supabase().from('app_user').update(patch).eq('id', me.id);
  fail(error);
}

/** 내 공간 id(없으면 만듦) */
export async function ensureSpace(): Promise<string> {
  const { data, error } = await supabase().rpc('ensure_my_space');
  fail(error);
  return data as string;
}

export async function fetchSpace(): Promise<Space | null> {
  const { data, error } = await supabase().from('couple_space').select('*').maybeSingle();
  fail(error);
  return data;
}

type SpacePatch = Omit<
  TablesUpdate<'couple_space'>,
  | 'id'
  | 'couple_state'
  | 'created_at'
  | 'created_by'
  | 'updated_at'
  | 'updated_by'
  | 'version'
  | 'deleted_at'
  | 'deleted_by'
>;
export async function updateSpace(patch: SpacePatch) {
  const id = await ensureSpace();
  const { error } = await supabase().from('couple_space').update(patch).eq('id', id);
  fail(error);
}

// 서버 space_goals(): 파트너 저금 항목이 ‘금액만 보여 주기’면 이름 대신 “개인 저금”(20 저금 항목, 25 S-13)
export async function fetchGoals(): Promise<Goal[]> {
  const { data, error } = await supabase()
    .rpc('space_goals')
    .is('deleted_at', null)
    .order('priority');
  fail(error);
  return data ?? [];
}

export async function updateGoal(id: string, patch: TablesUpdate<'goal'>) {
  const { error } = await supabase().from('goal').update(patch).eq('id', id);
  // 2026-12-16: 저축·투자 이름이 이미 있음(서버 트리거 goal_name_unique). 뜻을 그대로 올려 보낸다
  if (error?.message?.includes('duplicate_name')) throw new Error('duplicate_name');
  fail(error);
}

/** 휴지통으로(영구 삭제는 30일 뒤 예약 작업) */
export async function trashGoals(ids: string[]) {
  if (!ids.length) return;
  const { error } = await supabase()
    .from('goal')
    .update({ deleted_at: new Date().toISOString() }) // 지운 사람은 DB 트리거가 기록
    .in('id', ids);
  fail(error);
}

/** O-07: 쓸 수 있는 초대 코드(없으면 새로) */
export async function createInvite(): Promise<{ code: string; expiresAt: string }> {
  const { data, error } = await supabase().rpc('create_invite');
  fail(error);
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) throw new AuthCallError('unknown');
  return { code: row.code, expiresAt: row.expires_at };
}

// 고정지출 항목(O-36)
export type FixedExpense = Tables<'fixed_expense'>;
export async function fetchFixedExpenses(): Promise<FixedExpense[]> {
  const { data, error } = await supabase()
    .from('fixed_expense')
    .select('*')
    .is('deleted_at', null)
    .order('sort');
  fail(error);
  return data ?? [];
}

// 통장(O-63)
export type Account = Tables<'account'>;
export type AccountRole = Account['role'];
export async function fetchAccounts(): Promise<Account[]> {
  const { data, error } = await supabase()
    .from('account')
    .select('*')
    .is('deleted_at', null)
    .order('sort');
  fail(error);
  return data ?? [];
}

// 파트너 프로필(같은 공간 다른 사람). 없으면 null
export type PartnerProfile = {
  id: string;
  nickname: string | null;
  side: 'groom' | 'bride' | null;
  employment: Me['employment'];
  monthly_income: number | null;
  income_variable: boolean;
  payday: number | null;
  payday_last: boolean;
  allowance: number | null;
  /** 다른 수입 월 합계(O-35b) */
  other_income: number;
};
/** 파트너 출생연도(자산 순위 연령대 비교, 계산·배분 7-7). 파트너가 없거나 안 적었으면 null */
export async function fetchPartnerBirthYear(): Promise<number | null> {
  const { data, error } = await supabase().rpc('partner_birth_year');
  fail(error);
  return typeof data === 'number' ? data : null;
}
export async function fetchPartner(): Promise<PartnerProfile | null> {
  const { data, error } = await supabase().rpc('partner_profile');
  fail(error);
  const row = Array.isArray(data) ? data[0] : null;
  return (row as PartnerProfile | undefined) ?? null;
}
