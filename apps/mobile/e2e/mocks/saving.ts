import type { Page, Route } from '@playwright/test';
import { json } from './http';
import type { MemDb } from './app-db';
import { SB } from './supabase';

// v2.2 돈 기록 가짜 서버(20261203090000_v22_saving_together, 20261207090000_v22_saving_undo 흉내).
// 묶음(bundle_*)은 2026-11-30 ADR 0011로 없앰: 모든 저금은 공동 월급 계획 안, 주인 있는 저금은 주인만 고침.
// mockOnboarding 뒤에 붙여 그 메모리 DB(goals, checklists)를 같이 쓰고, 이 파일이 맡지 않은 요청은 그대로 넘김(route.fallback).
// 두 계정(찬우·예빈)은 같은 SavingDb를 나눠 쓰고, 페이지마다 보는 사람(viewer)만 다름.

type Row = Record<string, unknown>;
export interface SavingDb {
  moves: Row[];
  notes: Row[];
  moneyIns: Row[];
  /** 사람마다 받은 인앱 알림(kind, title, actor) */
  noti: { to: string; kind: string; title: string; actor: string | null }[];
  /** split_lines_configure로 받은 줄 설정 */
  lineSettings: Row[];
  reconciledAt: Record<string, string>;
}
export const newSavingDb = (): SavingDb => ({
  moves: [],
  notes: [],
  moneyIns: [],
  noti: [],
  lineSettings: [],
  reconciledAt: {},
});

const fail = (route: Route, message: string) =>
  json(route, { message, code: message === 'not_owner' ? '42501' : '22023' }, 400);

export async function mockSaving(page: Page, db: MemDb, s: SavingDb, viewer: string) {
  const lineSaved = (id: string) => {
    let v = Number(db.goals.find((g) => g.id === id)?.start_saved ?? 0);
    for (const c of db.checklists)
      for (const l of c.pay_check_line as Row[])
        if (l.goal_id === id && l.kind === 'saving' && l.state === 'checked')
          v += Number(l.actual ?? l.planned);
    return v;
  };
  // 모은 금액(계약 1): 이미 모은 금액 + 체크한 줄 + reason_code가 있는 움직임
  const saved = (id: string) =>
    lineSaved(id) +
    s.moves
      .filter((m) => m.goal_id === id && !m.deleted_at)
      .reduce((t, m) => t + (m.kind === 'in' ? Number(m.amount) : -Number(m.amount)), 0);
  const goalOf = (id: unknown) => db.goals.find((g) => g.id === id && !g.deleted_at);
  // 20270112090000 goal_editable: 주인 없는(같이) 저금이나 내 저금만
  const editable = (g: Row | undefined) =>
    !!g && (g.owner_user_id == null || g.owner_user_id === viewer);
  const other = () => (viewer === db.me.id ? String(db.partner?.id ?? '') : String(db.me.id));
  const adjust = (o: {
    goal: string;
    delta: number;
    code: string;
    reason?: string | null;
    hide?: boolean;
    note?: string | null;
    moneyIn?: string | null;
  }): string | { err: string } => {
    const g = goalOf(o.goal);
    if (!editable(g) || !g) return { err: 'not_owner' };
    if (saved(o.goal) + o.delta < 0) return { err: 'below_zero' };
    const id = `mv-${s.moves.length + 1}`;
    s.moves.push({
      id,
      space_id: 'space-1',
      goal_id: o.goal,
      kind: o.delta > 0 ? 'in' : 'out',
      amount: Math.abs(o.delta),
      created_by: viewer,
      created_at: new Date().toISOString(),
      reason_code: o.code,
      reason: o.reason ?? null,
      hide_from_summary: !!o.hide,
      money_in_id: o.moneyIn ?? null,
      note_id: o.note ?? null,
      deleted_at: null,
    });
    // 저금은 모두 같이 모으는 것(공동 계획)이라 상대에게 사람·금액·사유 없는 한 줄(계약 3). ‘주간 요약에 넣지 않기’면 없음,
    // 문구는 사유대로(20261213090000 계약 3 saving_adjust_title)
    if (!o.hide)
      s.noti.push({
        to: other(),
        kind: `saving_adjusted:${id}`,
        title:
          o.delta < 0 && ['used', 'note_paid'].includes(o.code)
            ? '같이 모으기에서 꺼내 썼어요'
            : o.delta > 0 && ['interest', 'custom'].includes(o.code)
              ? '같이 모으기에 더했어요'
              : '같이 모으기 금액을 맞췄어요',
        actor: null,
      });
    return id;
  };

  await page.route(`${SB}/**`, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fallback();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();
    const body = () => (req.postDataJSON() ?? {}) as Row;
    const fn = path.startsWith('/rest/v1/rpc/') ? path.slice('/rest/v1/rpc/'.length) : null;

    // 월급날 확인 → 월급 자동 수입 기록(20261224090000 pay_auto_income 흉내): 사람이 처음 확인(풀기 아님)할 때 사이클에 한 번.
    // 지워도 auto_income_at이 남아 다시 안 넣음. 날짜 = 그 사이클 월급날, 금액 = 내 월급(0원이면 안 넣음), 모은 금액에는 안 들어감
    if (fn === 'check_pay_line' || fn === 'confirm_payday') {
      const b0 = body();
      const c =
        fn === 'confirm_payday'
          ? db.checklists.find((x) => x.id === b0.p_checklist)
          : db.checklists.find((x) => (x.pay_check_line as Row[]).some((l) => l.id === b0.p_line));
      const human = fn === 'confirm_payday' || b0.p_state !== 'wait';
      const pay = Number(db.me.monthly_income ?? 0);
      if (c && human && !c.auto_income_at && pay > 0) {
        c.auto_income_at = new Date().toISOString();
        s.moneyIns.push({
          id: `in-auto-${s.moneyIns.length + 1}`,
          space_id: 'space-1',
          owner_user_id: viewer,
          amount: pay,
          received_on: c.cycle_start,
          kind: 'salary',
          name: null,
          source: 'payday_auto',
          created_at: new Date().toISOString(),
          deleted_at: null,
        });
      }
      return route.fallback();
    }
    // 수입 카드 기본값 저장(20261225090000 set_payday_income 흉내): 사이클에 한 번(찍혀 있으면 아무것도 안 함), 0원이면 기록 없이 찍기만
    if (fn === 'set_payday_income') {
      const b0 = body();
      const c = db.checklists.find((x) => x.id === b0.p_checklist);
      if (!c) return fail(route, 'no_checklist');
      if (c.auto_income_at) return json(route, null);
      c.auto_income_at = new Date().toISOString();
      const amt = Number(b0.p_amount ?? 0);
      if (amt <= 0) return json(route, null);
      const id = `in-auto-${s.moneyIns.length + 1}`;
      s.moneyIns.push({
        id,
        space_id: 'space-1',
        owner_user_id: viewer,
        amount: amt,
        received_on: c.cycle_start,
        kind: 'salary',
        name: null,
        source: 'payday_auto',
        created_at: new Date().toISOString(),
        deleted_at: null,
      });
      return json(route, id);
    }
    if (fn === 'goal_saved_sums')
      return json(
        route,
        db.goals
          .filter((g) => !g.deleted_at)
          .map((g) => ({ goal_id: g.id, saved: saved(String(g.id)) })),
      );
    if (fn === 'adjust_saving') {
      const b0 = body();
      const r = adjust({
        goal: String(b0.p_goal),
        delta: Number(b0.p_delta),
        code: String(b0.p_reason_code ?? 'fix'),
        reason: (b0.p_reason as string) ?? null,
        hide: !!b0.p_hide_from_summary,
      });
      return typeof r === 'string' ? json(route, r) : fail(route, r.err);
    }
    if (fn === 'undo_saving_adjust') {
      const m = s.moves.find(
        (x) => x.id === body().p_move && x.created_by === viewer && !x.deleted_at,
      );
      if (!m) return fail(route, 'not_found');
      m.deleted_at = new Date().toISOString();
      s.noti = s.noti.filter((n) => n.kind !== `saving_adjusted:${String(m.id)}`);
      const n = s.notes.find((x) => x.id === m.note_id);
      if (n) Object.assign(n, { paid: false, paid_move_id: null, paid_at: null });
      return json(route, null);
    }
    if (fn === 'goal_move_reasons') {
      const gid = body().p_goal;
      return json(
        route,
        s.moves
          .filter((m) => m.goal_id === gid && m.created_by === viewer && m.reason && !m.deleted_at)
          .map((m) => ({ id: m.id, reason: m.reason })),
      );
    }
    if (fn === 'reconcile_savings') {
      let n = 0;
      for (const it of body().p_items as Row[]) {
        const d = Number(it.actual) - saved(String(it.goal_id));
        if (d !== 0) {
          const r = adjust({ goal: String(it.goal_id), delta: d, code: 'reconcile' });
          if (typeof r !== 'string') return fail(route, r.err);
          n += 1;
        }
      }
      s.reconciledAt[viewer] = new Date().toISOString();
      return json(route, n);
    }
    if (fn === 'mark_note_paid') {
      const b0 = body();
      const n = s.notes.find((x) => x.id === b0.p_note && !x.deleted_at);
      if (!n) return fail(route, 'not_found');
      if (n.paid) return fail(route, 'already_paid');
      let mid: string | null = null;
      if (b0.p_subtract && Number(n.amount ?? 0) > 0) {
        const gid = String(n.goal_id ?? '');
        const r = adjust({
          goal: gid,
          delta: -Number(n.amount),
          code: 'note_paid',
          reason: String(n.name),
          note: String(n.id),
        });
        if (typeof r !== 'string') return fail(route, r.err);
        mid = r;
      }
      Object.assign(n, { paid: true, paid_at: new Date().toISOString(), paid_move_id: mid });
      return json(route, mid);
    }
    if (fn === 'unpay_saving_note') {
      const n = s.notes.find((x) => x.id === body().p_note);
      if (!n) return fail(route, 'not_found');
      const m = s.moves.find((x) => x.id === n.paid_move_id);
      if (m) {
        m.deleted_at = new Date().toISOString();
      }
      Object.assign(n, { paid: false, paid_at: null, paid_move_id: null });
      return json(route, null);
    }
    if (fn === 'log_money_in') {
      const b0 = body();
      const id = `in-${s.moneyIns.length + 1}`;
      s.moneyIns.push({
        id,
        space_id: 'space-1',
        owner_user_id: viewer,
        amount: b0.p_amount,
        received_on: b0.p_received_on ?? new Date().toISOString().slice(0, 10),
        kind: b0.p_kind ?? 'etc',
        // 2026-12-17 ‘직접 정하기’ 이름(20270211090000)
        name: b0.p_name ?? null,
        source: 'manual',
        created_at: new Date().toISOString(),
        deleted_at: null,
      });
      return json(route, id);
    }
    if (fn === 'distribute_money_in') {
      const b0 = body();
      const mi = s.moneyIns.find((x) => x.id === b0.p_money_in);
      if (!mi) return fail(route, 'not_found');
      const items = (b0.p_items as Row[]).filter((i) => Number(i.amount) > 0);
      const used = s.moves
        .filter((m) => m.money_in_id === mi.id && !m.deleted_at)
        .reduce((t, m) => t + Number(m.amount), 0);
      if (used + items.reduce((t, i) => t + Number(i.amount), 0) > Number(mi.amount))
        return fail(route, 'over');
      for (const i of items) {
        const r = adjust({
          goal: String(i.goal_id),
          delta: Number(i.amount),
          code: 'custom',
          moneyIn: String(mi.id),
        });
        if (typeof r !== 'string') return fail(route, r.err);
      }
      return json(route, items.length);
    }
    if (fn === 'split_lines_configure') {
      s.lineSettings.push(...(body().p_items as Row[]));
      return json(route, null);
    }
    if (fn === 'money_in_delete') {
      const mi = s.moneyIns.find((x) => x.id === body().p_id && !x.deleted_at);
      if (!mi) return fail(route, 'not_found');
      const at = new Date().toISOString();
      mi.deleted_at = at;
      for (const m of s.moves.filter((x) => x.money_in_id === mi.id && !x.deleted_at)) {
        m.deleted_at = at;
      }
      return json(route, null);
    }
    if (fn === 'money_in_restore') {
      const mi = s.moneyIns.find((x) => x.id === body().p_id && x.deleted_at);
      if (!mi) return fail(route, 'not_found');
      for (const m of s.moves.filter(
        (x) => x.money_in_id === mi.id && x.deleted_at === mi.deleted_at,
      )) {
        m.deleted_at = null;
      }
      mi.deleted_at = null;
      return json(route, null);
    }
    if (fn === 'money_in_set') {
      const b0 = body();
      const mi = s.moneyIns.find((x) => x.id === b0.p_id && !x.deleted_at);
      if (!mi) return fail(route, 'not_found');
      const put = s.moves
        .filter((m) => m.money_in_id === mi.id && !m.deleted_at)
        .reduce((t, m) => t + Number(m.amount), 0);
      if (b0.p_amount != null && Number(b0.p_amount) < put) return fail(route, 'bad_amount');
      if (b0.p_amount != null) mi.amount = b0.p_amount;
      if (b0.p_received_on) mi.received_on = b0.p_received_on;
      if (b0.p_kind) mi.kind = b0.p_kind;
      if (b0.p_clear_name) mi.name = null;
      else if (b0.p_name != null) mi.name = b0.p_name;
      return json(route, null);
    }
    if (
      path === '/rest/v1/goal_move_public' &&
      method === 'GET' &&
      url.searchParams.get('money_in_id') === 'not.is.null'
    )
      return json(
        route,
        s.moves
          .filter((m) => m.money_in_id && !m.deleted_at)
          .map((m) => ({ money_in_id: m.money_in_id, amount: m.amount })),
      );
    if (path === '/rest/v1/goal_move_public' && method === 'GET') {
      const gid = url.searchParams.get('goal_id')?.replace(/^eq\./, '');
      return json(
        route,
        s.moves
          .filter((m) => m.goal_id === gid && !m.deleted_at)
          .map((m) => {
            const out = { ...m };
            delete out.reason;
            delete out.deleted_at;
            return out;
          })
          .reverse(),
      );
    }
    if (path === '/rest/v1/money_in' && method === 'GET') {
      if (url.searchParams.get('source') === 'eq.manual') {
        const dates = url.searchParams.getAll('received_on');
        const from = dates.find((date) => date.startsWith('gte.'))?.slice(4) ?? '';
        const to = dates.find((date) => date.startsWith('lte.'))?.slice(4) ?? '';
        const records = s.moneyIns.filter((record) => {
          const visible = record.owner_user_id === viewer
            || (db.space?.couple_state === 'connected' && record.owner_user_id === other());
          const date = String(record.received_on);
          return visible && !record.deleted_at && record.source === 'manual'
            && date >= from && date <= to;
        });
        const offset = Number(url.searchParams.get('offset') ?? 0);
        const limit = Number(url.searchParams.get('limit') ?? records.length);
        return json(route, records.slice(offset, offset + limit));
      }
      return json(
        route,
        s.moneyIns.filter((m) => !m.deleted_at && (
          m.owner_user_id === viewer
          || (db.space?.couple_state === 'connected' && m.owner_user_id === other())
        )).reverse(),
      );
    }
    if (path === '/rest/v1/saving_note') {
      if (method === 'GET') {
        const gid = url.searchParams.get('goal_id')?.replace(/^eq\./, '');
        return json(
          route,
          s.notes.filter(
            (n) =>
              !n.deleted_at &&
              (!gid || n.goal_id === gid) &&
              (url.searchParams.get('paid') !== 'eq.false' || !n.paid),
          ),
        );
      }
      if (method === 'POST') {
        const r = body();
        const id = `note-${s.notes.length + 1}`;
        s.notes.push({
          id,
          paid: false,
          paid_at: null,
          paid_move_id: null,
          created_by: viewer,
          created_at: new Date().toISOString(),
          deleted_at: null,
          goal_id: null,
          ...r,
        });
        return json(route, { id }, 201);
      }
      if (method === 'PATCH') {
        const id = url.searchParams.get('id')?.replace(/^eq\./, '');
        const n = s.notes.find((x) => x.id === id);
        if (n) Object.assign(n, body());
        return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
      }
    }
    return route.fallback();
  });
}

/** 사람(to)에게 간 알림 제목들 */
export const notiTitles = (s: SavingDb, to: string) =>
  s.noti.filter((n) => n.to === to).map((n) => n.title);
