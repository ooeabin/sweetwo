import {
  SalaryChangeRowSchema,
  savingItemId,
  splitId,
  splitLineId,
  type Json,
  type PickArtKey,
  type SalaryChangeRowResponse,
  type SplitLineDraft,
  type SpendCategory,
  type Tables,
} from '@sweetwo/core';
import { AuthCallError } from './auth';
import { supabase } from './client';

// 월급 계획(W-01, O-50)와 이번 달 월급 체크리스트(W-02). 쓰기는 RPC로만(docs/spec/20-salary-plan.md).
export type SplitLine = Tables<'split_line'>;
export type SalarySplit = Tables<'salary_split'> & { split_line: SplitLine[] };
export type PayCheckLine = Tables<'pay_check_line'>;
export type PayChecklist = Tables<'pay_checklist'> & { pay_check_line: PayCheckLine[] };

const fail = (e: { message?: string } | null) => {
  if (e) throw new AuthCallError(e.message?.includes('fetch') ? 'network' : 'unknown');
};

/** 우리 둘 공간의 월급 계획 전부(각자 = 사람마다, 합쳐서 = 하나). 줄은 순서대로 */
export async function fetchSplits(): Promise<SalarySplit[]> {
  const { data, error } = await supabase()
    .from('salary_split')
    .select('*, split_line(*)')
    .order('sort', { referencedTable: 'split_line', ascending: true });
  fail(error);
  return (data ?? []) as SalarySplit[];
}

/** 이번 사이클 체크리스트(월급 계획마다 서버가 없으면 만듦, 예약 작업 전에 앱을 열어도 같게) */
export async function fetchChecklistsEnsured(today: string): Promise<PayChecklist[]> {
  const splits = await fetchSplits();
  await Promise.all(
    splits.map((s) => ensureChecklistOnce(s.owner_user_id ?? null, today).catch(() => null)),
  );
  return fetchCurrentChecklists(today);
}

/**
 * start_checklist(없으면 만드는 쓰기 RPC)는 주인·날짜마다 잠깐(20초) 안에 한 번만 부른다(2026-12-31 데브 서버 점검):
 * 체크리스트를 다시 읽을 때마다 불러서 Realtime 신호가 몰리면 쓰기 RPC가 수십 번 겹쳤다. 결과는 같고 서버 일만 줄인다
 */
const ENSURE_MS = 20_000;
const ensured = new Map<string, number>();
async function ensureChecklistOnce(owner: string | null, today: string) {
  const key = `${owner ?? ''}:${today}`;
  const at = ensured.get(key);
  if (at && Date.now() - at < ENSURE_MS) return;
  ensured.set(key, Date.now());
  try {
    await startChecklist(owner ?? undefined);
  } catch (e) {
    ensured.delete(key);
    throw e;
  }
}

/**
 * 줄 설정(06 3-1): 체크리스트에 넣기.
 * 2026-12-02 사용자 결정으로 ‘은행에서 자동으로 보내요’(auto_pay)와 ‘나가는 날’(auto_day)은 없앰 —
 * 앱은 돈을 옮기지 않는데 자동 확인은 ‘돈이 나갔다’고 단정하는 것이라, 확인 목록의 모든 줄을 사람이 확인한다
 */
export interface SplitLineSettings {
  inChecklist?: boolean;
}
const settingsJson = (l: SplitLineSettings) => ({
  ...(l.inChecklist !== undefined ? { in_checklist: l.inChecklist } : {}),
});

/**
 * 월급 계획 저장(줄 통째로 교체). owner: 각자면 사람 id, 합쳐서면 생략.
 * v2.2: 줄 설정을 넘기면 그 값, 안 넘기면 서버가 같은 줄(kind, goal, user, name)의 설정을 이어받음. 보내기 줄은 서버가 거절(send_locked)
 */
export async function saveSplit(
  lines: (SplitLineDraft & SplitLineSettings)[],
  owner?: string,
): Promise<string> {
  // ‘보내기’ 줄은 서버만 만듦(save_split send_locked, recalc_send_line). 읽은 줄을 그대로 다시 저장해도 빼고 보냄
  const p_lines = lines
    .filter((l) => l.kind !== 'send')
    .map((l) => ({
      kind: l.kind,
      amount: l.amount,
      goal_id: l.goalId ?? null,
      user_id: l.userId ?? null,
      name: l.name ?? null,
      // 지출 묶음(2026-12-03 추천 지출 줄부터 씀). 없으면 키를 빼서 서버가 같은 줄의 묶음을 이어받게 한다
      ...(l.category ? { category: l.category } : {}),
      ...settingsJson(l),
    })) as unknown as Json;
  const { data, error } = await supabase().rpc('save_split', { p_lines, p_owner: owner });
  fail(error);
  return data as string;
}

/** 지금 사이클 체크리스트를 만듦(이미 있으면 그것). 월급이 없으면 null */
export async function startChecklist(owner?: string): Promise<string | null> {
  const { data, error } = await supabase().rpc('start_checklist', { p_owner: owner });
  fail(error);
  return (data as string | null) ?? null;
}

/**
 * 온보딩 중 추천 월급 계획 다시 만들기 전(17 O-32, 2026-11-10 S2-01): 내 월급 계획과 공동 월급 계획, 그 체크리스트를 지움.
 * 온보딩을 마친 뒤에는 서버가 거부. 체크한 기록이 있으면 서버가 아무것도 지우지 않음
 */
export async function resetOnboardingPlan(): Promise<void> {
  const { error } = await supabase().rpc('onboarding_reset_plan');
  fail(error);
}

/**
 * 지금 볼 확인 목록(줄은 순서대로). 2026-12-14 ADR 0014(‘체크는 언제든’): 월 수입날이 오기 전에도
 * 다가오는 사이클 목록을 미리 만들어 두므로 **끝나지 않은 것 중 가장 이른 것**을 본다
 * (예전에는 `cycle_start <= 오늘 <= cycle_end`라 월 수입날 전에는 아무것도 없었다).
 * 지난 사이클은 cycle_end가 오늘보다 앞이라 여기 들어오지 않는다(늦은 확인은 fetchPastChecklists)
 */
export async function fetchCurrentChecklists(today: string): Promise<PayChecklist[]> {
  const { data, error } = await supabase()
    .from('pay_checklist')
    .select('*, pay_check_line(*)')
    .gte('cycle_end', today)
    .order('cycle_start', { ascending: true })
    .order('sort', { referencedTable: 'pay_check_line', ascending: true });
  fail(error);
  return (data ?? []) as PayChecklist[];
}

/** 지난 체크리스트(W-02 ‹ › 지난 달 보기, 읽기 전용). owner null = 합쳐서 공동. 최근 것부터 24개 */
export async function fetchPastChecklists(
  owner: string | null,
  before: string,
): Promise<PayChecklist[]> {
  let q = supabase()
    .from('pay_checklist')
    .select('*, pay_check_line(*)')
    .lt('cycle_end', before)
    .order('cycle_start', { ascending: false })
    .order('sort', { referencedTable: 'pay_check_line', ascending: true })
    .limit(24);
  q = owner === null ? q.is('owner_user_id', null) : q.eq('owner_user_id', owner);
  const { data, error } = await q;
  fail(error);
  return (data ?? []) as PayChecklist[];
}

/**
 * 줄 체크(checked), 풀기(wait), 이번 달은 못 했어요(skipped). 다른 금액은 actual(0이면 못 함).
 * note = 다른 금액으로 했을 때의 사유 한 줄(선택, 40자, 2026-12-18 사용자 결정)
 */
export async function checkPayLine(
  line: string,
  state: 'checked' | 'wait' | 'skipped',
  actual?: number,
  note?: string,
): Promise<'ok' | 'already_checked' | 'closed'> {
  const { error } = await supabase().rpc('check_pay_line', {
    p_line: line,
    p_state: state,
    p_actual: actual,
    p_note: note,
  });
  if (error?.message?.includes('already_checked')) return 'already_checked';
  if (error?.message?.includes('closed')) return 'closed';
  fail(error);
  return 'ok';
}

/** 한 저금 항목의 체크 줄(W-10 6번 저금 내역) */
export async function fetchGoalLines(
  goal: string,
): Promise<(PayCheckLine & { pay_checklist: { label: string; cycle_start: string } | null })[]> {
  const { data, error } = await supabase()
    .from('pay_check_line')
    .select('*, pay_checklist(label, cycle_start)')
    .eq('goal_id', goal)
    .order('checked_at', { ascending: false });
  fail(error);
  return (data ?? []) as never;
}

// 관리 형태(set_salary_mode·request_mode_change)는 20270117090000에서 지움(ADR 0011, 늘 하나)

/** S-11d 체크리스트 만드는 날(합쳐서 + 합류): 두 사람 월급날 중 하나(말일 = 31) */
export async function setJointCycleDay(day: number) {
  const { error } = await supabase().rpc('set_joint_cycle_day', { p_day: day });
  fail(error);
}

// ── W-01 영수증: 줄마다 바로 저장(2026-11-09, docs/spec/20-salary-plan.md W-01) ─────────────
// 서버 split_line_set / split_line_add / split_line_delete / split_reorder. 이번 달 체크 안 한 줄은 서버가 맞춤.

// ── 월급 계획 템플릿(2026-12-03 ADR 0012, 20 ‘월급 템플릿 W-01t’) ──
// 공간마다 최대 5벌, 그중 한 벌만 ‘이번 달 쓰는 템플릿’(salary_split.is_active). 확인 목록·홈은 활성 템플릿만 본다.

/** 템플릿을 더 만들 수 없음(5벌), 이름 1~20자. 2026-12-14부터 어떤 템플릿이든 지울 수 있어 `active_template`은 없앰 */
export type TemplateBlockReason = 'too_many_templates' | 'bad_name';
export class TemplateBlocked extends Error {
  constructor(readonly reason: TemplateBlockReason) {
    super(reason);
  }
}
const TEMPLATE_REASONS: TemplateBlockReason[] = ['too_many_templates', 'bad_name'];
const failTemplate = (e: { message?: string } | null) => {
  const r = TEMPLATE_REASONS.find((x) => e?.message?.includes(x));
  if (r) throw new TemplateBlocked(r);
  fail(e);
};

/** 새 템플릿. copyFrom을 주면 그 템플릿 줄을 그대로 베끼고, 없으면 줄 없는 빈 템플릿. 새 템플릿 id */
export async function addPlanTemplate(name: string, copyFrom?: string | null): Promise<string> {
  const { data, error } = await supabase().rpc('split_template_add', {
    p_name: name,
    p_copy_from: copyFrom ?? undefined,
  });
  failTemplate(error);
  const id = splitId.safeParse(data);
  if (!id.success) throw new AuthCallError('unknown');
  return id.data;
}

/** 템플릿 이름 바꾸기(1~20자) */
export async function renamePlanTemplate(split: string, name: string) {
  const { error } = await supabase().rpc('split_template_rename', { p_split: split, p_name: name });
  failTemplate(error);
}

/** 템플릿 지우기(이번 달 쓰는 템플릿은 서버가 거절) */
export async function deletePlanTemplate(split: string) {
  const { error } = await supabase().rpc('split_template_delete', { p_split: split });
  failTemplate(error);
}

/**
 * 이번 달은 이 템플릿으로(ADR 0012 결정 5). 이름이 use로 시작하면 React 훅 규칙과 헷갈려 pick으로(2026-12-03): 이번 사이클 확인 목록에서 아직 확인하지 않은 줄만 새 템플릿 줄로 바뀌고,
 * 이미 확인했거나 건너뛴 줄은 그대로 남는다
 */
export async function pickPlanTemplate(split: string) {
  const { error } = await supabase().rpc('split_template_use', { p_split: split });
  failTemplate(error);
}

/** 고칠 수 없음: 같은 이름, 남의 몫 줄(ADR 0011), 해제 대기, 직접 추가 줄 20개(2026-11-27, 예전 10), 보내기 줄(v2.2 서버 계산) */
export type SplitBlockReason =
  'duplicate_line' | 'not_owner' | 'unlink_pending' | 'too_many_custom' | 'send_locked';
export class SplitBlocked extends Error {
  constructor(readonly reason: SplitBlockReason) {
    super(reason);
  }
}
const REASONS: SplitBlockReason[] = [
  'duplicate_line',
  'not_owner',
  'unlink_pending',
  'too_many_custom',
  'send_locked',
];
const failSplit = (e: { message?: string } | null) => {
  const r = REASONS.find((x) => e?.message?.includes(x));
  if (r) throw new SplitBlocked(r);
  fail(e);
};

/**
 * 줄 하나 금액·이름(이름은 직접 추가 줄만). category: 지출 묶음(직접 추가 줄만, 없으면 그대로).
 * memo: 줄 메모 한 줄(40자, 2026-12-03). 빈 글자를 주면 지움.
 * starter: ‘같이’ 줄의 시작한 사람 몫(2026-12-07 ADR 0013, core `sharesToSave`가 amount와 함께 낸다).
 * 주인 있는 줄에 주면 서버가 거절한다. 주지 않으면 비율이 그대로 유지된다
 */
export async function setSplitLine(
  line: string,
  o: {
    amount?: number;
    name?: string;
    category?: SpendCategory;
    memo?: string | null;
    starter?: number;
    /** 직접 정하기 아이콘(지출 세트, 2026-12-18). 주지 않으면 그대로 */
    art?: PickArtKey;
  },
) {
  const { error } = await supabase().rpc('split_line_set', {
    p_line: line,
    p_amount: o.amount,
    p_name: o.name,
    p_category: o.category,
    p_memo: o.memo ?? undefined,
    p_clear_memo: o.memo === null || o.memo === '' ? true : undefined,
    p_starter: o.starter,
    p_art: o.art,
  });
  failSplit(error);
}

/** 지출 줄 추가(직접 추가 줄, 되돌리기면 지운 기본 줄도). sort = 넣을 자리(없으면 맨 아래). 새 줄 id */
export async function addSplitLine(
  split: string,
  o: {
    kind: Exclude<SplitLineDraft['kind'], 'saving'>;
    amount: number;
    name?: string;
    userId?: string;
    sort?: number;
    /** 지출 묶음(직접 추가 줄만, 2026-11-27). 없으면 묶음 없음 */
    category?: SpendCategory;
    /** 줄 메모 한 줄(40자, 2026-12-03) */
    memo?: string;
    /** 직접 정하기 아이콘(지출 세트, 2026-12-18) */
    art?: PickArtKey;
  },
): Promise<string> {
  const { data, error } = await supabase().rpc('split_line_add', {
    p_split: split,
    p_kind: o.kind,
    p_amount: o.amount,
    p_name: o.name,
    p_user: o.userId,
    p_sort: o.sort,
    p_category: o.category,
    p_memo: o.memo,
    p_art: o.art,
  });
  failSplit(error);
  const id = splitLineId.safeParse(data);
  if (!id.success) throw new AuthCallError('unknown');
  return id.data;
}

/**
 * 지출 줄 누구 몫(ADR 0011 결정 4, 서버 split_line_set_owner): owner = 사람 id, null = 같이. 직접 추가 줄만(그 밖 bad_kind),
 * 주인 있는 줄은 주인만(not_owner). 저축·투자는 saving.ts setSavingOwner
 */
export async function setLineOwner(line: string, owner: string | null) {
  const { error } = await supabase().rpc('split_line_set_owner', {
    p_line: line,
    // 생성 타입은 null을 못 받게 적혀 있지만 서버 함수는 null(= 같이)을 받음
    p_owner: owner as string,
  });
  failSplit(error);
}

/** 줄 지우기(저금 줄 = 그만 모음, 기록은 남음) */
export async function deleteSplitLine(line: string) {
  const { error } = await supabase().rpc('split_line_delete', { p_line: line });
  failSplit(error);
}

/** 저축·투자 줄을 **이 템플릿에서만** 빼기(2026-12-16, 항목·모은 금액은 그대로. ‘그만 모으기’는 saving.ts stopSavingItem) */
export async function splitSavingOff(line: string) {
  const { error } = await supabase().rpc('split_saving_off', { p_line: line });
  failSplit(error);
}

/** 빼 뒀던 저축·투자 항목을 이 템플릿에 다시 넣기(2026-12-16). 새 줄 id */
export async function splitSavingOn(
  split: string,
  goal: string,
  amount: number,
): Promise<string> {
  const { data, error } = await supabase().rpc('split_saving_on', {
    p_split: split,
    p_goal: goal,
    p_amount: amount,
  });
  failSplit(error);
  const id = splitLineId.safeParse(data);
  if (!id.success) throw new AuthCallError('unknown');
  return id.data;
}

/**
 * 템플릿 줄 전체를 한 번에 저장(2026-12-16 사용자 결정, W-01 머리 ‘저장하기’, 서버 save_template_lines).
 * version = 초안을 시작할 때의 `salary_split.version`. 그 사이 상대가 바꿨으면 아무것도 저장하지 않고 StaleTemplate.
 * lines = 저장한 뒤 모습 그대로(저축·투자 줄이 앞, 배열 순서가 곧 줄 순서). 저장한 뒤의 version을 돌려준다
 */
export async function saveTemplateLines(
  split: string,
  version: number,
  lines: TemplateLineSave[],
): Promise<number> {
  const { data, error } = await supabase().rpc('save_template_lines', {
    p_split: split,
    p_version: version,
    p_lines: lines as unknown as Json,
  });
  if (error?.message?.includes('stale_template')) throw new StaleTemplate();
  failSplit(error);
  return Number(data ?? version);
}

/** 상대가 먼저 바꿔서 저장하지 못함(2026-12-16). 앱이 새로 받아올지 묻는다 */
export class StaleTemplate extends Error {
  constructor() {
    super('stale_template');
  }
}

/** save_template_lines에 보내는 줄 하나(id가 없으면 새 줄, new_goal이면 새 저축·투자 항목) */
export type TemplateLineSave = {
  id?: string;
  kind: 'saving' | 'custom';
  amount: number;
  starter?: number;
  name?: string;
  category?: SpendCategory;
  memo?: string | null;
  user_id?: string | null;
  goal_id?: string;
  /** 직접 정하기 아이콘(지출 줄, 2026-12-18). 없으면 서버가 그대로 둠 */
  art?: PickArtKey;
  new_goal?: {
    name: string;
    owner?: string | null;
    memo?: string;
    /** 직접 정하기 아이콘(저축·투자 세트, 2026-12-18) */
    art?: PickArtKey;
  };
};

/** 순서(그 월급 계획의 모든 줄 id, 저금 줄이 앞) */
export async function reorderSplit(split: string, ids: string[]) {
  const { error } = await supabase().rpc('split_reorder', { p_split: split, p_ids: ids });
  failSplit(error);
}

/**
 * 월급 계획 변경 신호(Realtime postgres_changes, salary_split 행: 서버 RPC마다 updated_at·version이 오름).
 * 받으면 splitKeys를 무효화. 돌려준 함수로 끊음
 */
/**
 * 체크리스트 줄이 바뀌면 신호(Realtime pay_check_line, 같은 공간만. RLS가 읽을 수 있는 줄만 보냄).
 * 합쳐서 모드에서 상대가 공동 체크리스트를 체크하면 홈 큰 상자·W-02가 바로 바뀜(2026-11-11 QA 4구간 S4-02)
 */
export function subscribeCheckLines(spaceId: string, on: () => void) {
  const ch = supabase()
    .channel(`pay_check_line:${spaceId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'pay_check_line', filter: `space_id=eq.${spaceId}` },
      () => on(),
    )
    .subscribe();
  return () => {
    void supabase().removeChannel(ch);
  };
}

/** 저금 항목(goal) 변경 신호(2026-11-12 QA 7구간 S7-02, 20261123090000 발행). 읽기 권한은 goal_select 그대로 */
export function subscribeGoals(spaceId: string, on: () => void) {
  const ch = supabase()
    .channel(`goal:${spaceId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'goal', filter: `space_id=eq.${spaceId}` },
      () => on(),
    )
    .subscribe();
  return () => {
    void supabase().removeChannel(ch);
  };
}

export function subscribeSplits(spaceId: string, on: () => void) {
  const ch = supabase()
    .channel(`salary_split:${spaceId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'salary_split', filter: `space_id=eq.${spaceId}` },
      () => on(),
    )
    .subscribe();
  return () => {
    void supabase().removeChannel(ch);
  };
}

// ─────────────────────────── v2.2 확인 루프(07, 서버 20261201090000_v22_check_loop) ───────────────────────────

/**
 * 줄 설정 여러 줄 한 번에(split_lines_configure: W-01 줄 설정, W-01d 자동 줄 고르기, W-11e). 키가 없으면 그대로.
 * 권한은 월급 계획 고치기와 같음(각자 = 주인, 합쳐서 = 둘 다)
 */
export async function configureSplitLines(items: ({ id: string } & SplitLineSettings)[]) {
  const p_items = items.map((i) => ({ id: i.id, ...settingsJson(i) })) as unknown as Json;
  const { error } = await supabase().rpc('split_lines_configure', { p_items });
  failSplit(error);
}

/** 늦은 확인 마지막 날(late_check_until). 목록이 없으면 null */
export async function fetchLateCheckUntil(checklist: string): Promise<string | null> {
  const { data, error } = await supabase().rpc('late_check_until', { p_checklist: checklist });
  fail(error);
  return typeof data === 'string' ? data : null;
}

// ─────────────────────────── v2.2 날짜를 정한 월급 변경(07 5장, S-11c) ───────────────────────────

/** S-11c 저장 못 함: 지난 달, 금액 범위, 공간 없음 */
export class SalaryChangeBlocked extends Error {
  constructor(readonly reason: 'bad_month' | 'bad_amount' | 'already_applied') {
    super(reason);
  }
}
const failChange = (e: { message?: string } | null) => {
  for (const r of ['bad_month', 'bad_amount', 'already_applied'] as const)
    if (e?.message?.includes(r)) throw new SalaryChangeBlocked(r);
  fail(e);
};

/**
 * 월급 변경 예약(schedule_salary_change). from·until = 'YYYY-MM'(그 달 1일로 보냄). 이번 사이클이면 서버가 바로 적용.
 * 같은 사람의 아직 적용 안 한 변경 중 시작 달 이후 것은 취소됨. 새 변경 id
 */
export async function scheduleSalaryChange(o: {
  amount: number;
  from: string;
  until: string | null;
}): Promise<string> {
  const { data, error } = await supabase().rpc('schedule_salary_change', {
    p_amount: o.amount,
    p_from: `${o.from.slice(0, 7)}-01`,
    p_until: o.until ? `${o.until.slice(0, 7)}-01` : undefined,
  });
  failChange(error);
  const id = savingItemId.safeParse(data); // uuid 검사
  if (!id.success) throw new AuthCallError('unknown');
  return id.data;
}

/** 아직 적용 안 한 월급 변경 취소(적용한 것은 already_applied) */
export async function cancelSalaryChange(id: string) {
  const { error } = await supabase().rpc('cancel_salary_change', { p_id: id });
  failChange(error);
}

/** 월급 변경 목록(본인 + 같이 계열 상대, RLS). 최근 시작 달부터 */
export async function fetchSalaryChanges(): Promise<SalaryChangeRowResponse[]> {
  const { data, error } = await supabase()
    .from('salary_change')
    .select('*')
    .order('effective_from', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(50);
  fail(error);
  return (data ?? []).map((r) => SalaryChangeRowSchema.parse(r));
}

/** 월급 변경 신호(Realtime salary_change). 받으면 salaryChangeKeys 무효화 */
export function subscribeSalaryChanges(spaceId: string, on: () => void) {
  const ch = supabase()
    .channel(`salary_change:${spaceId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'salary_change', filter: `space_id=eq.${spaceId}` },
      () => on(),
    )
    .subscribe();
  return () => {
    void supabase().removeChannel(ch);
  };
}

/** O-32 ‘날짜가 정해져 있지 않아요’(app_user.payday_none): 확인 목록·월급날 알림 없음, 기간(07 6장)으로 봄 */
export async function setPaydayNone(userId: string, on: boolean) {
  const { error } = await supabase().from('app_user').update({ payday_none: on }).eq('id', userId);
  fail(error);
}
