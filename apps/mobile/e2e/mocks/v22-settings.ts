import type { Page } from '@playwright/test';
import { json, rpcError } from './http';
import type { MemDb } from './app-db';
import { SB, YEBIN } from './supabase';

// v2.2 PR 11(공개·관계·설정) 서버 흉내: mockOnboarding 위에 얹음(나중에 건 route가 먼저 받음, 모르면 fallback).
// 날짜를 정한 월 수입 변경(schedule/cancel_salary_change, salary_change),
// 다시 연결(request/answer_reconnect, reconnect_request), 자산 공개·순위 동의.
// 관리 형태·공개 단계·분담·묶음은 2026-11-30 ADR 0011로 없앰.
// 계약은 supabase/migrations/20261202090000~20261204090000 머리 주석.

export interface V22SettingsDb {
  salaryChanges: Record<string, unknown>[];
  reconnects: Record<string, unknown>[];
  rankRequests: Record<string, unknown>[];
  /** 다시 연결 ‘다시 받지 않기’를 고른 상대 */
  blocked: boolean;
  calls: { fn: string; body: Record<string, unknown> }[];
}

const err = rpcError;

export async function mockV22Settings(page: Page, db: MemDb, now: Date): Promise<V22SettingsDb> {
  const v: V22SettingsDb = {
    salaryChanges: [],
    reconnects: [],
    rankRequests: [],
    blocked: false,
    calls: [],
  };
  const today = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  const meRow = db.me as Record<string, unknown>;
  if (meRow.push_kinds === undefined) meRow.push_kinds = {};
  if (meRow.rank_consent === undefined) meRow.rank_consent = false;
  if (meRow.asset_share_default === undefined) meRow.asset_share_default = null;

  await page.route(`${SB}/**`, async (route) => {
    const req = route.request();
    const method = req.method();
    if (method === 'OPTIONS') return route.fallback();
    const url = new URL(req.url());
    const path = url.pathname;
    const body = () => (req.postData() ? (req.postDataJSON() as Record<string, unknown>) : {});

    if (path.startsWith('/rest/v1/rpc/')) {
      const fn = path.slice('/rest/v1/rpc/'.length);
      const b = body();
      // ── 월급 변경 ──
      if (fn === 'schedule_salary_change') {
        v.calls.push({ fn, body: b });
        const from = String(b.p_from);
        if (from.slice(0, 7) < today.slice(0, 7)) return err(route, 'bad_month');
        const id = `00000000-0000-4000-8000-${String(v.salaryChanges.length + 1).padStart(12, '0')}`;
        // 적용일 = 그 달의 사이클 시작일(월급날, 말일·짧은 달은 그 달 끝). 오늘 이전이면 바로(서버 salary_change_day)
        const y = Number(from.slice(0, 4));
        const m = Number(from.slice(5, 7));
        const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
        const pd = db.me.payday_last ? last : Math.min(Number(db.me.payday ?? 1), last);
        const applyDay = `${from.slice(0, 7)}-${String(pd).padStart(2, '0')}`;
        // ‘이번 달부터’는 월급날 전이어도 바로(서버 20261208090000 계약 2)
        const nowApply = from.slice(0, 7) === today.slice(0, 7) || applyDay <= today;
        const row: Record<string, unknown> = {
          id,
          user_id: db.me.id,
          space_id: db.space?.id,
          amount: b.p_amount,
          effective_from: from,
          until_month: b.p_until ?? null,
          revert_amount: nowApply ? db.me.monthly_income : null,
          applied_at: nowApply ? now.toISOString() : null,
          reverted_at: null,
          cancelled_at: null,
          created_at: now.toISOString(),
        };
        if (nowApply) db.me.monthly_income = Number(b.p_amount);
        v.salaryChanges.push(row);
        return json(route, id);
      }
      if (fn === 'cancel_salary_change') {
        v.calls.push({ fn, body: b });
        const c = v.salaryChanges.find((x) => x.id === b.p_id);
        if (c?.applied_at) return err(route, 'already_applied');
        if (c) c.cancelled_at = now.toISOString();
        return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
      }
      // ── 다시 연결(복구 없는 새 요청, 7일 1번) ──
      if (fn === 'request_reconnect') {
        v.calls.push({ fn, body: b });
        const mine = v.reconnects.filter((x) => x.from_user === db.me.id);
        if (mine.some((x) => now.getTime() - Date.parse(String(x.created_at)) < 7 * 86400_000))
          return err(route, 'too_soon', 'P0001');
        v.reconnects.push({
          id: `rc-${v.reconnects.length + 1}`,
          from_user: db.me.id,
          to_user: YEBIN,
          created_at: now.toISOString(),
          status: v.blocked ? 'silenced' : 'open',
          blocked: v.blocked,
          answered_at: null,
          invite_code: null,
        });
        return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
      }
      if (fn === 'answer_reconnect') {
        v.calls.push({ fn, body: b });
        const r = v.reconnects.find((x) => x.to_user === db.me.id && x.status === 'open');
        if (!r) return err(route, 'no_request', 'P0001');
        if (!b.p_accept) {
          Object.assign(r, { status: 'declined', blocked: b.p_block === true });
          return json(route, null);
        }
        Object.assign(r, { status: 'accepted', invite_code: 'K7M2QX' });
        return json(route, 'K7M2QX');
      }
      // ── 자산 공개·순위 ──
      if (fn === 'set_asset_share_default') {
        meRow.asset_share_default = b.p_vis;
        return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
      }
      if (fn === 'request_rank_consent') {
        v.calls.push({ fn, body: b });
        meRow.rank_consent = true;
        const id = `rr-${v.rankRequests.length + 1}`;
        v.rankRequests.push({
          id,
          space_id: db.space?.id,
          from_user: db.me.id,
          status: 'open',
          created_at: now.toISOString(),
          expires_at: new Date(now.getTime() + 7 * 86400_000).toISOString(),
          answered_at: null,
        });
        return json(route, id);
      }
      if (fn === 'set_rank_consent') {
        v.calls.push({ fn, body: b });
        meRow.rank_consent = b.p_on === true;
        return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
      }
      return route.fallback();
    }
    // ── 표 읽기 ──
    if (path === '/rest/v1/salary_change' && method === 'GET')
      return json(route, [...v.salaryChanges].reverse());
    if (path === '/rest/v1/reconnect_request' && method === 'GET')
      return json(route, v.reconnects.filter((x) => x.status !== 'silenced').reverse());
    if (path === '/rest/v1/rank_consent_request' && method === 'GET')
      return json(route, v.rankRequests.filter((x) => x.status === 'open').reverse());
    return route.fallback();
  });
  return v;
}
