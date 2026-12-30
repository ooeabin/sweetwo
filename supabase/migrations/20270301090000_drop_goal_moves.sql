-- 모은 금액·목표·달성 2단계 정리(2026-12-17 사용자 결정 ‘모은 금액 개념 자체 없애기’ 1단계 20270212090000·20270213090000의 2단계,
-- 2026-12-30 사용자 결정 ‘없어진 개념 정리’). 앱·core가 더는 읽지 않는 것을 지운다.
-- 1) 돈 움직임 표 goal_move(+뷰 goal_move_public, 트리거 goal_move_partner_change·goal_move_closed, enum goal_move_reason)와
--    그 위 RPC: adjust_saving·undo_goal_move·move_goal·move_goal_saved·finish_goal_use·saving_adjust_title·goal_asset_sums·
--    goal_checked_sums·goal_saved·goal_saved_sums·saving_after_change·emergency_asset_add(옛 비상금, 표는 20261101180000에서 지움)
-- 2) 달성: goal.achieved_at·achieved_seen 열, goal_auto_achieve·goal_mark_achieved·saving_unachieve(늘 비어 있던 것)
-- 3) 잔액 맞추기: app_user.last_reconciled_at
-- 4) 읽던 함수 다시 쓰기: admin_metrics(reconcile_minus 0/0), metric_couple_month, move_owned_rows, money_in_delete·restore,
--    revert_partner_change, goal_no_target, join_context(items.saved = 0), month_us_saved(total = 0), check_pay_line, log_money_in
-- 남기는 것: notification.kind 값(goal_achieved 등 enum), month_us.saved_total(기록), goal.status 값 achieved(enum)

-- ── 1. 트리거 ──
drop trigger if exists goal_move_partner_change on public.goal_move;
drop trigger if exists goal_move_closed on public.goal_move;
drop function if exists public.goal_move_partner_change();
drop function if exists public.goal_move_closed();

-- ── 2. 읽던 함수 다시 쓰기 ──

-- admin_metrics
create or replace function public.admin_metrics(p_months integer DEFAULT 6)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  a public.admin_user := public.admin_require(array['super', 'ops', 'cs', 'analyst']::public.admin_role[]);
  d0 date := public.kst_today();
  n integer := least(greatest(coalesce(p_months, 6), 1), 12);
  t30 timestamptz := ((d0 - 29)::timestamp at time zone 'Asia/Seoul');
  t90 timestamptz := ((d0 - 89)::timestamp at time zone 'Asia/Seoul');
  m0 date := date_trunc('month', d0)::date;
  north jsonb;
  lead_ jsonb;
  guard jsonb;
  g jsonb;
begin
  -- 북극성(달마다): 연결 커플 중 confirmed and saved, 혼자 쓰는 사람(같은 정의), 그중 사람이 직접 확인한 비율, 묶음 커플 비율
  select coalesce(jsonb_agg(x.v order by x.month), '[]'::jsonb) into north from (
    select mo.month, jsonb_build_object(
      'month', to_char(mo.month, 'YYYY-MM'),
      'couples', count(*) filter (where z.linked and z.confirmed and z.saved),
      'connected', count(*) filter (where z.linked),
      'solo', count(*) filter (where not z.linked and z.confirmed and z.saved),
      'manual', public.metric_ratio(count(*) filter (where z.linked and z.confirmed and z.saved and z.manual),
                                    count(*) filter (where z.linked and z.confirmed and z.saved)),
      'bundle', public.metric_ratio(count(*) filter (where z.linked and z.confirmed and z.saved and z.bundled),
                                    count(*) filter (where z.linked and z.confirmed and z.saved))) as v
    from (select (m0 - make_interval(months => k))::date as month from generate_series(0, n - 1) k) mo
    -- 그 달에 커플이 없어도 달 칸은 0으로
    left join lateral (
      select s.linked, s.bundled, r.confirmed, r.saved, r.manual
      from (
        select c.id, c.couple_state in ('connected', 'unlink_pending') as linked,
          false as bundled
        from public.couple_space c
        where c.deleted_at is null
          and (c.created_at at time zone 'Asia/Seoul')::date < (mo.month + interval '1 month')::date
          and exists (select 1 from public.app_user u where u.space_id = c.id and u.status = 'active')) s
      cross join lateral public.metric_couple_month(s.id, mo.month) r) z on true
    group by mo.month) x;

  -- 선행(32 0-2 중 DB로 셀 수 있는 것)
  lead_ := jsonb_build_object(
    -- 첫 저금률: 최근 30일 온보딩을 마친 사람 중 24시간 안 저금 1개 이상(만든 사람 기준)
    'first_saving', (
      select public.metric_ratio(
        count(*) filter (where exists (
          select 1 from public.goal gl where gl.created_by = u.id and gl.deleted_at is null
            and gl.created_at <= u.onboarding_done_at + interval '24 hours')),
        count(*))
      from public.app_user u where u.status = 'active' and u.onboarding_done_at >= t30),
    -- 첫 월급날 확인률: 손 줄이 있는 사람마다 첫 확인 목록(7일이 지난 것) 중 7일 안 손 줄이 모두 끝남
    'first_payday', (
      select public.metric_ratio(
        count(*) filter (where not exists (
          select 1 from public.pay_check_line l where l.checklist_id = f.id
            and (l.state = 'wait' or l.checked_at >= ((f.cycle_start + 7)::timestamp at time zone 'Asia/Seoul')))),
        count(*))
      from (select distinct on (coalesce(c.owner_user_id, c.space_id)) c.*
            from public.pay_checklist c
            where exists (select 1 from public.pay_check_line l where l.checklist_id = c.id)
            order by coalesce(c.owner_user_id, c.space_id), c.cycle_start) f
      where f.cycle_start <= d0 - 7 and f.cycle_start > d0 - 97),
    -- 자동 줄 설정률: 2026-12-02 자동 줄을 없애 늘 0/0(응답 모양은 그대로, 2026-12-30 열 삭제)
    'auto_line', (
      select public.metric_ratio(0::bigint, 0::bigint)),
    -- 돈 들어왔어요 사용(이번 달): 월급 계획이 있는 사람 중 이번 달 1건 이상, 날짜 있음 / 없음 따로
    'money_in', (
      select jsonb_build_object(
        'dated', public.metric_ratio(count(*) filter (where not u.payday_none and used), count(*) filter (where not u.payday_none)),
        'none', public.metric_ratio(count(*) filter (where u.payday_none and used), count(*) filter (where u.payday_none)))
      from public.app_user u
      cross join lateral (select exists (
        select 1 from public.money_in mi where mi.owner_user_id = u.id and mi.deleted_at is null and mi.source = 'manual'
          and mi.received_on >= m0) as used) z
      where u.status = 'active' and exists (
        select 1 from public.salary_split sp where sp.space_id = u.space_id
          and (sp.owner_user_id = u.id or sp.owner_user_id is null))),
    -- 묶음률(지금): 각자 계열 연결 커플 중 묶음 1개 이상
    'bundle', (
      select public.metric_ratio(0::bigint, 0::bigint)),
    -- 분담 제안 수락률(최근 90일, 답이 난 것): 수락 ÷ (수락 + 거절 + 만료)
    'split_accept', (
      select public.metric_ratio(0::bigint, 0::bigint)),
    -- 순위 같이 보기: 연결 커플 중 두 사람 모두 동의
    'rank_pair', (
      select public.metric_ratio(
        count(*) filter (where (select count(*) from public.app_user u where u.space_id = c.id and u.status = 'active'
                                  and u.rank_consent) >= 2),
        count(*))
      from public.couple_space c where c.deleted_at is null and c.couple_state = 'connected'));

  -- 가드레일(32 0-3 중 넷). limit = 경보 기준 %, alert = 기준을 넘음
  guard := '[]'::jsonb;
  -- 요청 거절: 최근 30일 끝난 관리 형태·분담 요청 중 거절 + 만료
  g := public.metric_ratio(0::bigint, 0::bigint);
  guard := guard || jsonb_build_array(g || jsonb_build_object('kind', 'request_declined', 'limit', 50));
  -- 연결 해제: 최근 30일 해제 요청 ÷ 연결 커플(해제 대기 포함)
  select public.metric_ratio(
    (select count(distinct space_id) from public.couple_unlink where requested_at >= t30),
    (select count(*) from public.couple_space where deleted_at is null and couple_state in ('connected', 'unlink_pending')))
    into g;
  guard := guard || jsonb_build_array(g || jsonb_build_object('kind', 'unlink', 'limit', 1));
  -- 자동 줄 바꿈: 자동 줄이 없어 늘 0/0(2026-12-30 열 삭제, 경보 모양은 그대로)
  g := public.metric_ratio(0::bigint, 0::bigint);
  guard := guard || jsonb_build_array(g || jsonb_build_object('kind', 'auto_line_changed', 'limit', 10));
  -- 잔액 차이: 2026-12-17 모은 금액을 없애 늘 0/0(2026-12-30 goal_move 표 삭제, 경보 모양은 그대로)
  g := public.metric_ratio(0::bigint, 0::bigint);
  guard := guard || jsonb_build_array(g || jsonb_build_object('kind', 'reconcile_minus', 'limit', 20));
  select coalesce(jsonb_agg(x || jsonb_build_object('alert', (x->>'pct') is not null and (x->>'pct')::int > (x->>'limit')::int)),
                  '[]'::jsonb)
    into guard from jsonb_array_elements(guard) x;

  return jsonb_build_object('north_star', north, 'leading', lead_, 'guardrails', guard, 'at', now());
end;
$function$;

-- metric_couple_month
create or replace function public.metric_couple_month(p_space uuid, p_month date)
 RETURNS TABLE(confirmed boolean, saved boolean, manual boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  sp public.couple_space;
  m0 date := date_trunc('month', p_month)::date;
  m1 date := (date_trunc('month', p_month) + interval '1 month')::date;
  rep public.pay_checklist;
  ws timestamptz;
  we timestamptz;
  lists uuid[];
  owners uuid[];
  ok_lists boolean;
  ok_none boolean;
begin
  select * into sp from public.couple_space where id = p_space;
  select array_agg(c.id), array_agg(c.owner_user_id) into lists, owners
    from public.pay_checklist c
    where c.space_id = p_space and c.cycle_start >= m0 and c.cycle_start < m1
      and (case when true then c.owner_user_id is null else c.owner_user_id is not null end);
  select c.* into rep from public.pay_checklist c where c.id = any (coalesce(lists, '{}'))
    order by (c.owner_user_id is distinct from sp.created_by), c.cycle_start limit 1;
  if rep.id is not null then
    ws := rep.cycle_start::timestamp at time zone 'Asia/Seoul';
    we := (rep.cycle_end + 1)::timestamp at time zone 'Asia/Seoul';
  else
    ws := m0::timestamp at time zone 'Asia/Seoul';
    we := m1::timestamp at time zone 'Asia/Seoul';
  end if;

  ok_lists := not exists (
    select 1 from public.pay_check_line l
    where l.checklist_id = any (coalesce(lists, '{}')) and l.state = 'wait');
  -- 확인 목록이 없는 날짜 없는 사람(같이 계열에 공동 목록이 있으면 그것만 봄)
  ok_none := not exists (
    select 1 from public.app_user u
    where u.space_id = p_space and u.status = 'active' and u.payday_none
      and not (true and lists is not null)
      and not (u.id = any (coalesce(owners, '{}')))
      and not exists (
        select 1 from public.money_in mi
        where mi.owner_user_id = u.id and mi.deleted_at is null
          and mi.received_on >= m0 - 29 and mi.received_on < m1));

  return query select
    ok_lists and ok_none,
    exists (
      select 1 from public.pay_check_line l
      where l.space_id = p_space and l.kind = 'saving' and l.state = 'checked'
        and coalesce(l.actual, l.planned) > 0 and l.checked_at >= ws and l.checked_at < we),
    exists (
      select 1 from public.pay_check_line l
      where l.checklist_id = any (coalesce(lists, '{}'))
        and (l.checked_by is not null or l.state = 'skipped'));
end;
$function$;

-- move_owned_rows
create or replace function public.move_owned_rows(p_from uuid, p_user uuid, p_to uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  goals uuid[];
  js uuid;
  ns uuid;
  c record;
  nc uuid;
begin
  -- 내 명의 자산·부채(이력 함께), 내 수입 기록, 내 월급 변경
  update public.asset_history h set space_id = p_to
    from public.asset a where a.id = h.asset_id and a.space_id = p_from and a.owner = 'person' and a.owner_user_id = p_user;
  update public.asset set space_id = p_to, goal_id = null
    where space_id = p_from and owner = 'person' and owner_user_id = p_user;
  update public.money_in set space_id = p_to where space_id = p_from and owner_user_id = p_user;
  update public.salary_change set space_id = p_to where space_id = p_from and user_id = p_user;

  -- 주인이 나인 저금(모은 내역 goal_move·사용할 곳 메모는 2026-12-30 없앰)
  select coalesce(array_agg(id), '{}') into goals from public.goal
    where space_id = p_from and owner_user_id = p_user;
  update public.goal set space_id = p_to where id = any (goals);

  -- 혼자 월급 계획: 내 용돈 + 주인이 나인 줄(설정 그대로)
  select id into js from public.salary_split where space_id = p_from and owner_user_id is null and is_active;
  insert into public.salary_split (space_id, owner_user_id, updated_by) values (p_to, null, p_user) returning id into ns;
  if js is not null then
    insert into public.split_line (split_id, space_id, kind, goal_id, user_id, name, amount, sort,
                                   in_checklist, category)
      select ns, p_to, l.kind, l.goal_id, l.user_id, l.name, l.amount,
        (row_number() over (order by l.sort) - 1)::int, l.in_checklist, l.category
      from public.split_line l
      where l.split_id = js and l.user_id = p_user and l.kind in ('allowance', 'custom', 'saving')
        and (l.kind <> 'saving' or l.goal_id = any (goals));
  end if;

  -- 확인 기록(내 저금 줄·내 줄): 확인 목록을 새 공간에 복사해 옮김(모은 금액 유실 없음)
  for c in
    select distinct cl.* from public.pay_checklist cl
    join public.pay_check_line x on x.checklist_id = cl.id
    where cl.space_id = p_from and (x.goal_id = any (goals) or x.user_id = p_user)
    order by cl.cycle_start
  loop
    insert into public.pay_checklist (space_id, split_id, owner_user_id, cycle_start, cycle_end, label, state,
                                      confirmed_at, confirmed_by, auto_income_at)
      values (p_to, ns, null, c.cycle_start, c.cycle_end, c.label, c.state, c.confirmed_at, c.confirmed_by, c.auto_income_at)
      on conflict do nothing
      returning id into nc;
    if nc is null then
      select id into nc from public.pay_checklist where space_id = p_to and owner_user_id is null and cycle_start = c.cycle_start;
    end if;
    update public.pay_check_line set checklist_id = nc, space_id = p_to,
        split_line_id = (select n.id from public.split_line n join public.split_line o on o.id = pay_check_line.split_line_id
                         where n.split_id = ns and n.kind = o.kind and n.goal_id is not distinct from o.goal_id
                           and n.user_id is not distinct from o.user_id and n.name is not distinct from o.name limit 1)
      where checklist_id = c.id and (goal_id = any (goals) or user_id = p_user);
    nc := null;
  end loop;
end;
$function$;

drop function if exists public.confirm_auto_lines(uuid, date);
drop function if exists public.auto_due_date(date, date, smallint);

-- money_in_delete
create or replace function public.money_in_delete(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.money_in set deleted_at = now() where id = p_id and owner_user_id = auth.uid() and deleted_at is null;
  if not found then
    raise exception 'not_found' using errcode = '42501';
  end if;
  -- 나눠 넣은 goal_move 되돌리기는 2026-12-17 모은 금액을 없애며 사라짐(표는 2026-12-30 지움)
end;
$$;

-- money_in_restore
create or replace function public.money_in_restore(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.money_in;
begin
  select * into m from public.money_in where id = p_id and owner_user_id = auth.uid() and deleted_at is not null for update;
  if m.id is null then
    raise exception 'not_found' using errcode = '42501';
  end if;
  update public.money_in set deleted_at = null where id = m.id;
end;
$$;

-- revert_partner_change
create or replace function public.revert_partner_change(p_notification uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  g record;
  cnt integer := 0;
  actor uuid;
  sid uuid;
  first_noun text;
  first_target text;
  old_lines jsonb;
  k text[];
  who text := (select nickname from public.app_user where id = auth.uid());
begin
  if not exists (select 1 from public.notification where id = p_notification and user_id = uid) then
    raise exception 'no_notification' using errcode = '42501';
  end if;
  for g in select * from public.partner_change_group(p_notification) x where x.ok order by x.ids[1] loop
    actor := g.actor_id;
    sid := g.space_id;
    first_noun := coalesce(first_noun, g.noun);
    first_target := coalesce(first_target, g.target);
    if g.topic = 'goal' and g.field = 'amount' then
      update public.goal set target_amount = (g.before_raw #>> '{}')::bigint, version = version + 1,
          updated_at = now(), updated_by = uid
        where id = g.ref_id;
    elsif g.topic = 'goal' and g.field = 'deadline' then
      update public.goal set deadline = (g.before_raw #>> '{}')::date, version = version + 1,
          updated_at = now(), updated_by = uid
        where id = g.ref_id;
    elsif g.topic = 'goal_meta' and g.field = 'name' then
      update public.goal set name = g.before_raw #>> '{}', version = version + 1, updated_at = now(), updated_by = uid
        where id = g.ref_id;
    elsif g.topic = 'split' then
      k := string_to_array(g.field, ':');
      select jsonb_agg(jsonb_build_object('kind', kind, 'goal_id', goal_id, 'user_id', user_id, 'name', name, 'amount', amount))
        into old_lines from public.split_line where split_id = g.ref_id and kind <> 'send';
      update public.split_line l set amount = (g.before_raw #>> '{}')::bigint
        where l.split_id = g.ref_id and l.kind::text = k[1]
          and l.goal_id is not distinct from nullif(k[2], '')::uuid
          and l.user_id is not distinct from nullif(k[3], '')::uuid
          and l.name is not distinct from nullif(array_to_string(k[4:], ':'), '');
      update public.salary_split set version = version + 1, updated_at = now(), updated_by = uid where id = g.ref_id;
      perform public.log_split_changes(g.ref_id, old_lines);
      perform public.sync_checklist(g.ref_id);
    elsif g.topic = 'care' and g.field = 'memo' then
      update public.care_day set memo = g.before_raw #>> '{}', version = version + 1, updated_at = now(), updated_by = uid
        where id = g.ref_id;
    else
      continue;
    end if;
    update public.partner_change set reverted_at = now(), reverted_by = uid where id = any (g.ids);
    cnt := cnt + 1;
  end loop;
  if cnt = 0 then
    raise exception 'not_revertible' using errcode = '22023';
  end if;
  -- 돌리면서 내가 남긴 변경 기록은 아래 한 건으로 대신 알림(같은 알림 두 번 막음, 활동·주간 요약에는 그대로 셈)
  update public.partner_change set sent_at = now()
    where actor_id = uid and sent_at is null and created_at = now();
  perform public.notify(actor, sid, 'partner_change',
    coalesce(nullif(who, ''), '파트너') || '님이 이전 값으로 돌렸어요', -- [확인 필요] 14 v2.2 R-08
    first_noun || case when cnt > 1 then ', ' || (cnt - 1) || '개 더' else '' end,
    coalesce(first_target, '/'), null, uid, 'pcr:' || p_notification);
  return cnt;
end;
$function$;

-- goal_no_target
create or replace function public.goal_no_target()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.target_amount := null;
  new.deadline := null;
  new.start_saved := 0;
  if new.status = 'achieved' then
    new.status := 'active';
  end if;
  return new;
end;
$$;

-- join_context
create or replace function public.join_context()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  sid uuid;
  my uuid;
  s public.couple_space;
  starter public.app_user;
  until timestamptz;
  joint jsonb;
  sp public.salary_split;
begin
  if uid is null then
    return null;
  end if;
  select space_id into my from public.app_user where id = uid and status = 'active';
  if my is not null and exists (select 1 from public.invite i where i.space_id = my and i.used_by = uid) then
    sid := my;
  else
    select i.space_id, i.reserved_until into sid, until from public.invite i
      join public.couple_space x on x.id = i.space_id and x.deleted_at is null
      where i.reserved_by = uid and i.reserved_until > now() and i.used_at is null
      order by i.reserved_until desc limit 1;
  end if;
  if sid is null then
    return null;
  end if;
  select * into s from public.couple_space where id = sid;
  select * into starter from public.app_user where id = s.created_by;
  if true then
    select * into sp from public.salary_split where space_id = sid and owner_user_id is null and is_active;
    if sp.id is not null then
      joint := jsonb_build_object(
        'version', sp.version,
        'lines', coalesce((
          select jsonb_agg(jsonb_build_object('kind', l.kind, 'amount', l.amount, 'goal_id', l.goal_id,
                   'user_id', l.user_id, 'name', l.name) order by l.sort)
          from public.split_line l where l.split_id = sp.id and l.kind <> 'send'), '[]'::jsonb),
        'items', coalesce((
          select jsonb_agg(jsonb_build_object('id', g.id, 'target', g.target_amount, 'deadline', g.deadline,
                   'saved', 0::bigint) order by g.priority, g.created_at)
          from public.goal g where g.space_id = sid and g.deleted_at is null and g.closed_at is null), '[]'::jsonb));
    end if;
  end if;
  return jsonb_build_object(
    'space_id', sid,
    'member', coalesce(my = sid, false),
    'reserved_until', until,
    'starter_id', starter.id,
    'starter_nickname', starter.nickname,
    -- 줄이 있는 월급 계획만(관리 형태를 고를 때 set_salary_mode가 만든 빈 공동 월급 계획은 아직 없는 것)
    'has_plan', exists (select 1 from public.salary_split x join public.split_line l on l.split_id = x.id
                        where x.space_id = sid and x.owner_user_id is distinct from uid),
    'prefill', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'amount', a.amount, 'estimated', a.estimated)
             order by a.created_at)
      from public.asset a
      where a.space_id = sid and a.owner = 'person' and a.owner_user_id is null and a.created_by <> uid
        and a.deleted_at is null), '[]'::jsonb),
    'joint', joint);
end;
$function$;

-- month_us_saved
create or replace function public.month_us_saved(p_user uuid)
 RETURNS TABLE(total bigint, cnt integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  sp public.couple_space;
  t bigint;
  n integer;
begin
  select s.* into sp from public.couple_space s join public.app_user u on u.space_id = s.id where u.id = p_user;
  -- 2026-12-17 모은 금액 없앰: 합은 늘 0(month_us.saved_total 모양은 그대로)
  return query select 0::bigint, count(*)::int from public.goal g
    where g.space_id = sp.id and g.deleted_at is null and g.closed_at is null;
end;
$function$;

-- check_pay_line(saving_unachieve 부르던 줄만 뺌)
create or replace function public.check_pay_line(
  p_line uuid,
  p_state text,
  p_actual bigint default null::bigint,
  p_note text default null::text
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  uid uuid := auth.uid();
  sid uuid := (select space_id from public.app_user where id = auth.uid());
  today date := public.kst_today();
  l public.pay_check_line;
  c public.pay_checklist;
  late_ boolean;
  manual_before integer;
  manual_after integer;
  who text := (select nickname from public.app_user where id = auth.uid());
  other uuid;
  mixed boolean;
  to_state text;
  note_ text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into l from public.pay_check_line where id = p_line for update;
  if l.id is null or l.space_id is distinct from sid then
    raise exception 'no_line' using errcode = '42501';
  end if;
  select * into c from public.pay_checklist where id = l.checklist_id;
  if c.owner_user_id is not null and c.owner_user_id <> uid then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if c.owner_user_id is null and not public.pay_line_mine(l.kind::text, l.user_id, null, c.space_id, uid) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  late_ := c.cycle_end < today;
  if (late_ and today > public.late_check_until(c.id)) or (not late_ and c.state = 'closed') then
    raise exception 'closed' using errcode = '22023';
  end if;
  if p_state not in ('checked', 'wait', 'skipped') then
    raise exception 'bad_state' using errcode = '22023';
  end if;
  if p_state = 'checked' and l.state = 'checked' and l.checked_by is not null and l.checked_by <> uid then
    raise exception 'already_checked' using errcode = 'P0001';
  end if;
  if p_actual is not null and (p_actual < 0 or p_actual > 99999999999) then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if note_ is not null and length(note_) > 40 then
    raise exception 'bad_note' using errcode = '22023';
  end if;
  select count(*) filter (where state = 'wait') into manual_before
    from public.pay_check_line where checklist_id = c.id;
  -- 2026-12-18 사용자 결정 “0원도 ‘확인’ 상태로 남기는 걸로”: 0원이어도 건너뜀으로 바꾸지 않는다
  -- (‘이번 달은 건너뛸게요’ 기능을 없애 0원은 ‘그만큼만 했다’는 뜻이다)
  to_state := case when p_state = 'wait' and (late_ or c.state = 'closed') then 'skipped'
                   else p_state end;
  update public.pay_check_line set
    state = to_state,
    -- 0원도 그대로 남긴다(2026-12-18): null = 계획대로, 0 = 0원으로 했음
    actual = case when p_state = 'checked' and p_actual is not null then p_actual end,
    -- 사유는 다른 금액으로 확인했을 때만 남긴다(체크를 풀면 비움)
    note = case when p_state = 'checked' and p_actual is not null then note_ end,
    checked_by = case when to_state = 'wait' or (p_state = 'wait' and late_) then null else uid end,
    checked_at = case when to_state = 'wait' or (p_state = 'wait' and late_) then null else now() end,
    on_behalf = false,
    late = late_ and p_state <> 'wait'
  where id = p_line
  returning * into l;
  perform public.checklist_restate(c.id);
  if p_state <> 'wait' then
    perform public.pay_auto_income(c.id);
  end if;
  select count(*) filter (where state = 'wait') into manual_after
    from public.pay_check_line where checklist_id = c.id;
  if not late_ and manual_before > 0 and manual_after = 0 and c.owner_user_id = uid then
    select id into other from public.app_user
      where space_id = c.space_id and status = 'active' and id <> uid limit 1;
    if other is not null then
      mixed := exists (select 1 from public.pay_check_line where checklist_id = c.id and state = 'skipped');
      perform public.notify(other, c.space_id, 'partner_done',
        coalesce(who || '님이', '파트너가') || ' ' || public.md_label(c.cycle_start) || ' 월 수입 확인을 마쳤어요',
        null, '/salary?who=' || uid, null, uid, 'done:' || c.id);
    end if;
  end if;
  if l.kind = 'saving' and l.goal_id is not null then
  end if;
end;
$function$;

-- log_money_in(goal_move 조건만 뺌)
create or replace function public.log_money_in(p_amount bigint, p_received_on date default null,
  p_kind public.money_in_kind default 'etc', p_name text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := (select space_id from public.app_user where id = auth.uid());
  rid uuid;
  on_ date := coalesce(p_received_on, public.kst_today());
  k public.money_in_kind := coalesce(p_kind, 'etc');
  nm text := nullif(btrim(p_name), '');
begin
  if sid is null then
    raise exception 'no_space' using errcode = '42501';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 99999999999 then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if nm is not null and char_length(nm) > 20 then
    raise exception 'bad_name' using errcode = '22023';
  end if;
  if on_ > public.kst_today() then
    raise exception 'future_date' using errcode = '22023';
  end if;
  select m.id into rid from public.money_in m
    where m.owner_user_id = uid and m.deleted_at is null and m.source = 'manual'
      and m.amount = p_amount and m.received_on = on_ and m.kind = k
      and m.name is not distinct from nm
      and m.created_at > now() - interval '1 hour'
    order by m.created_at desc limit 1;
  if rid is not null then
    return rid;
  end if;
  insert into public.money_in (space_id, owner_user_id, amount, received_on, kind, name)
    values (sid, uid, p_amount, on_, k, nm)
    returning id into rid;
  return rid;
end;
$$;

-- ── 3. RPC·보조 함수 ──
drop function if exists public.adjust_saving(uuid, bigint, public.goal_move_reason, text, boolean, uuid, uuid);
drop function if exists public.undo_goal_move(uuid);
drop function if exists public.move_goal(uuid, text, bigint);
drop function if exists public.move_goal_saved(uuid, uuid);
drop function if exists public.finish_goal_use(uuid, bigint);
drop function if exists public.saving_adjust_title(text, public.goal_move_reason);
drop function if exists public.goal_asset_sums();
drop function if exists public.goal_checked_sums();
drop function if exists public.goal_saved_sums();
drop function if exists public.goal_saved(uuid);
drop function if exists public.saving_after_change(uuid);
drop function if exists public.goal_auto_achieve(uuid);
drop function if exists public.goal_mark_achieved(uuid, uuid);
drop function if exists public.saving_unachieve(uuid);
drop function if exists public.emergency_asset_add(uuid, bigint);

-- ── 4. 표·뷰·enum·열 ──
drop view if exists public.goal_move_public;
drop table if exists public.goal_move;
drop type if exists public.goal_move_reason;
alter table public.goal drop column if exists achieved_at, drop column if exists achieved_seen;
alter table public.app_user drop column if exists last_reconciled_at;
