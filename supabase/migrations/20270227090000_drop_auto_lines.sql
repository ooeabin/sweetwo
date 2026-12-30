-- 자동 줄 2단계 정리(2026-12-02 사용자 결정 ‘은행에서 자동으로 보내요’ 없앰, 1단계 20270118090000_drop_auto_pay가 값을 끄고 입력을 무시).
-- 2026-12-30 사용자 결정 ‘없어진 개념 정리’: 앱·core가 더는 읽지 않는 것을 확인하고 열·함수·트리거를 지운다.
-- 1) 분석 트리거(pay_check_line_auto_event·goal_move_auto_event)와 metric_auto_line_event·metric_auto_move_event
-- 2) auto_confirm_due_lines(늘 0이던 것)·confirm_auto_lines·auto_due_date
-- 3) 열을 읽던 함수 다시 쓰기: admin_metrics(auto_line·auto_line_changed는 0/0, 응답 모양 그대로), complete_join,
--    make_checklist, save_split, split_line_defaults, sync_checklist, move_owned_rows, 그리고 pay_check_line.auto를
--    읽던 check_pay_line·confirm_payday·metric_couple_month·send_evening/morning_notifications·send_progress_news
-- 4) 열 삭제: split_line.auto_pay·auto_day, pay_check_line.auto·auto_due, goal_move.auto_line_id·auto_on.
--    goal_move_reason 값 'auto'와 pay_checklist.auto_income_at(월 수입날 자동 입금 기록, 다른 기능)은 그대로.

-- ── 1. 분석 트리거 ──
drop trigger if exists pay_check_line_auto_event on public.pay_check_line;
drop trigger if exists goal_move_auto_event on public.goal_move;
drop function if exists public.metric_auto_line_event();
drop function if exists public.metric_auto_move_event();

-- ── 2. 자동 확인 함수 ──
do $$
begin
  if exists (select 1 from cron.job where jobname = 'auto-confirm-lines') then
    perform cron.unschedule('auto-confirm-lines');
  end if;
end $$;
drop function if exists public.auto_confirm_due_lines(date);

-- ── 3. 열을 읽던 함수 ──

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
  -- 잔액 차이: 최근 90일 잔액 맞추기로 맞춘 저금 중 −로 맞춘 것(G7)
  select public.metric_ratio(count(distinct m.goal_id) filter (where m.kind = 'out'), count(distinct m.goal_id))
    into g
  from public.goal_move m where m.reason_code = 'reconcile' and m.deleted_at is null and m.created_at >= t90;
  guard := guard || jsonb_build_array(g || jsonb_build_object('kind', 'reconcile_minus', 'limit', 20));
  select coalesce(jsonb_agg(x || jsonb_build_object('alert', (x->>'pct') is not null and (x->>'pct')::int > (x->>'limit')::int)),
                  '[]'::jsonb)
    into guard from jsonb_array_elements(guard) x;

  return jsonb_build_object('north_star', north, 'leading', lead_, 'guardrails', guard, 'at', now());
end;
$function$;

-- complete_join
create or replace function public.complete_join(p_lines jsonb DEFAULT NULL::jsonb, p_version integer DEFAULT NULL::integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  sid uuid := public.joining_space();
  v integer;
  merged jsonb := '[]'::jsonb;
  x jsonb;
  y jsonb;
  k text;
  idx integer;
  found_at integer;
begin
  select version into v from public.salary_split where space_id = sid and owner_user_id is null and is_active;
  perform public._accept_join(sid);
  if p_lines is not null then
    if p_version is not null and v is distinct from p_version then
      raise exception 'split_changed' using errcode = 'P0001';
    end if;
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind', l.kind, 'goal_id', l.goal_id, 'user_id', l.user_id,
             'name', l.name, 'amount', l.amount, 'category', l.category, 'in_checklist', l.in_checklist))
             order by l.sort), '[]'::jsonb)
      into merged
      from public.split_line l join public.salary_split s on s.id = l.split_id
      where s.space_id = sid and s.owner_user_id is null and s.is_active and l.kind not in ('send', 'shared_account');
    for x in select * from jsonb_array_elements(p_lines) loop
      k := x->>'kind';
      if k = 'allowance' and not (x ? 'user_id') then
        x := x || jsonb_build_object('user_id', uid);
      end if;
      found_at := null;
      idx := 0;
      for y in select * from jsonb_array_elements(merged) loop
        if y->>'kind' = k and ((k = 'allowance' and y->>'user_id' = x->>'user_id')
            or (k = 'saving' and y->>'goal_id' = x->>'goal_id')
            or (k not in ('allowance', 'saving') and y->>'name' = btrim(x->>'name'))) then
          found_at := idx;
          exit;
        end if;
        idx := idx + 1;
      end loop;
      if found_at is null then
        merged := merged || jsonb_build_array(x);
      else
        merged := jsonb_set(merged, array[found_at::text], (merged->found_at) || x);
      end if;
    end loop;
    perform public.save_split(merged, null);
    perform public.start_checklist(null);
  end if;
  update public.couple_space set couple_state = 'connected' where id = sid and couple_state = 'not_joined';
  update public.invite set used_at = coalesce(used_at, now()) where space_id = sid and used_by = uid;
  update public.app_user
    set onboarding_step = 'P-06',  -- 2026-12-11: 예전 case when p_lines is null then 'P-WAIT'
        onboarding_done_at = coalesce(onboarding_done_at, now())
    where id = uid;
  update public.asset set owner_user_id = uid
    where space_id = sid and owner = 'person' and owner_user_id is null and created_by <> uid;
end;
$function$;

-- make_checklist
create or replace function public.make_checklist(p_space uuid, p_owner uuid, p_today date default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  sid uuid := p_space;
  split uuid;
  from_ date;
  dday smallint;
  today date := coalesce(p_today, public.kst_today());
  base date := date_trunc('month', coalesce(p_today, public.kst_today()))::date;
  k integer;
  mon date;
  s date;
  e date;
  nom date;
  cl uuid;
begin
  select id, checklist_from into split, from_ from public.salary_split
    where space_id = sid and owner_user_id is not distinct from p_owner and is_active;
  if split is null then
    raise exception 'no_split' using errcode = '22023';
  end if;
  -- 날짜 없는 사람은 cycle_day가 null(계약 3)
  dday := public.cycle_day(sid, p_owner);
  if dday is null then
    return null;
  end if;
  -- 오늘 이전(오늘 포함) 가장 늦은 앞당긴 기준일. 다음 달 1일이 앞당겨져 이번 달 말일 근처가 될 수 있어 다음 달까지 봄
  for k in reverse 1..-1 loop
    mon := (base + make_interval(months => k))::date;
    s := public.shifted_cycle_date(sid, dday, extract(year from mon)::int, extract(month from mon)::int);
    exit when s <= today;
  end loop;
  nom := public.cycle_date(dday, extract(year from mon)::int, extract(month from mon)::int);
  e := public.shifted_cycle_date(sid, dday, extract(year from mon + interval '1 month')::int,
                                 extract(month from mon + interval '1 month')::int) - 1;

  -- 이미 있으면 그것(앞당기기 전 원래 날로 만든 이번 사이클 목록 포함)
  select id into cl from public.pay_checklist
    where space_id = sid and owner_user_id is not distinct from p_owner and cycle_start between s and nom
    order by cycle_start limit 1;
  if cl is not null then
    return cl;
  end if;
  -- 첫 사이클 소급 없음(계약 2, D1): 월급 계획을 만들기 전에 시작한 사이클은 만들지 않는다.
  -- 2026-12-14 ADR 0014(사용자 결정 ‘체크는 언제든’): 대신 **다가오는 사이클 목록을 미리 만든다**.
  -- cycle_start는 그대로 그 월 수입날이고, 날짜가 되기 전에도 그 줄을 체크할 수 있다
  if from_ is not null and s < from_ then
    mon := (mon + interval '1 month')::date;
    s := public.shifted_cycle_date(sid, dday, extract(year from mon)::int, extract(month from mon)::int);
    nom := public.cycle_date(dday, extract(year from mon)::int, extract(month from mon)::int);
    e := public.shifted_cycle_date(sid, dday, extract(year from mon + interval '1 month')::int,
                                   extract(month from mon + interval '1 month')::int) - 1;
    select id into cl from public.pay_checklist
      where space_id = sid and owner_user_id is not distinct from p_owner and cycle_start between s and nom
      order by cycle_start limit 1;
    if cl is not null then
      return cl;
    end if;
  end if;
  -- 관리 방식을 바꾼 달: 옛 방식 체크리스트가 아직 이번 사이클이면 그대로 두고 새 방식은 다음 월급날부터(20 ‘다시 계산되는 때’)
  if exists (
    select 1 from public.pay_checklist
    where space_id = sid and state <> 'closed' and cycle_end >= today
      and (owner_user_id is null) <> (p_owner is null)
  ) then
    return null;
  end if;
  -- 끝난 옛 방식 체크리스트도 닫음
  update public.pay_check_line set state = 'skipped'
    where state = 'wait' and checklist_id in (
      select id from public.pay_checklist
      where space_id = sid and (owner_user_id is null) <> (p_owner is null) and cycle_end < today);
  update public.pay_checklist set state = 'closed'
    where space_id = sid and (owner_user_id is null) <> (p_owner is null) and cycle_end < today and state <> 'closed';
  -- 원래 날로 끝을 잡아 둔 지난 목록은 앞당긴 날 전날에 끝(두 목록이 겹치지 않게)
  update public.pay_checklist set cycle_end = least(cycle_end, s - 1)
    where space_id = sid and owner_user_id is not distinct from p_owner and cycle_start < s and cycle_end >= s;
  -- 2026-11-23 사용자 결정(W-02 135): 사이클이 넘어가도 지난 달 손 줄은 바로 ‘건너뜀’이 되지 않고 대기로 남아
  -- 다음 사이클 끝(late_check_until)까지 늦게 확인할 수 있음(07 4장). 늦은 확인 기간이 끝난 목록만 닫고, 남은 줄을 건너뜀으로
  update public.pay_check_line set state = 'skipped'
    where state = 'wait' and checklist_id in (
      select id from public.pay_checklist
      where space_id = sid and owner_user_id is not distinct from p_owner and cycle_start < s
        and today > public.late_check_until(id));
  update public.pay_checklist set state = 'closed'
    where space_id = sid and owner_user_id is not distinct from p_owner and cycle_start < s and state <> 'closed'
      and today > public.late_check_until(id);
  insert into public.pay_checklist (space_id, split_id, owner_user_id, cycle_start, cycle_end, label)
    values (sid, split, p_owner, s, e, extract(month from s)::int || '월 월급')
    returning id into cl;
  -- 모든 줄이 대기(wait)로 생기고 사람이 확인한다(2026-12-02 자동 줄 없앰, 2026-12-30 열 삭제)
  insert into public.pay_check_line (checklist_id, space_id, split_line_id, kind, goal_id, user_id, name, planned, sort)
    select cl, sid, l.id, l.kind, l.goal_id, p.who, l.name, p.planned, l.sort
    from public.split_line l
    -- ADR 0013: ‘같이’ 줄은 사람마다 자기 몫 한 줄
    cross join lateral public.pay_line_shares(l.space_id, l.user_id, l.amount, l.starter_amount) p
    where l.split_id = split and l.in_checklist and p.planned > 0;
  return cl;
end;
$$;

-- save_split
create or replace function public.save_split(p_lines jsonb, p_owner uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := (select space_id from public.app_user where id = auth.uid());
  split uuid;
  l jsonb;
  i integer := 0;
  customs integer := 0;
  old_customs integer := 0;
  k public.split_line_kind;
  old_lines jsonb;
  old_set jsonb := '[]'::jsonb;
  g uuid;
  u uuid;
  nm text;
  prev jsonb;
begin
  if sid is null then
    raise exception 'no_space' using errcode = '42501';
  end if;
  if (select couple_state from public.couple_space where id = sid) = 'unlink_pending' then
    raise exception 'unlink_pending' using errcode = '42501';
  end if;
  if p_owner is not null then
    raise exception 'joint_split_has_no_owner' using errcode = '22023';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) > 60 then
    raise exception 'bad_lines' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lines) x where x->>'kind' in ('send', 'shared_account')) then
    raise exception 'send_locked' using errcode = '42501';
  end if;

  select id into split from public.salary_split where space_id = sid and owner_user_id is null and is_active;
  if split is not null then
    select jsonb_agg(jsonb_build_object('kind', kind, 'goal_id', goal_id, 'user_id', user_id, 'name', name, 'amount', amount))
             filter (where kind <> 'send'),
           coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'goal_id', goal_id, 'user_id', user_id, 'name', name,
             'in_checklist', in_checklist, 'category', category, 'art', art)), '[]'::jsonb)
      into old_lines, old_set from public.split_line where split_id = split;
    update public.salary_split set updated_by = uid, updated_at = now(), version = version + 1 where id = split;
    select count(*) into old_customs from public.split_line where split_id = split and kind = 'custom';
    delete from public.split_line where split_id = split;
  else
    insert into public.salary_split (space_id, owner_user_id, updated_by) values (sid, null, uid) returning id into split;
  end if;

  for l in select * from jsonb_array_elements(p_lines) loop
    k := (l->>'kind')::public.split_line_kind;
    -- 2026-12-01: 용돈 줄은 받지 않음(생활비·고정지출과 같음, 옛 앱이 보내도 그 줄만 빠짐)
    continue when k in ('allowance', 'living', 'fixed');
    -- 2026-12-07: 0원 줄은 두지 않음(추천값이 0원으로 계산한 줄도 저장하지 않고 뺀다)
    continue when coalesce((l->>'amount')::bigint, 0) <= 0;
    if k = 'saving' and not exists (
        select 1 from public.goal g0
        where g0.id = (l->>'goal_id')::uuid and g0.space_id = sid and g0.deleted_at is null) then
      raise exception 'bad_goal' using errcode = '22023';
    end if;
    if k = 'custom' and (l->>'user_id') is not null and not exists (
        select 1 from public.app_user where id = (l->>'user_id')::uuid and space_id = sid) then
      raise exception 'bad_user' using errcode = '22023';
    end if;
    if k = 'custom' then
      customs := customs + 1;
      if customs > greatest(20, old_customs) then
        raise exception 'too_many_custom' using errcode = '22023';
      end if;
    end if;
    g := case when k = 'saving' then (l->>'goal_id')::uuid end;
    nm := case when k = 'custom' then btrim(l->>'name') end;
    u := case
      when k = 'custom' and l ? 'user_id' then (l->>'user_id')::uuid
      when k = 'custom' then (select (x->>'user_id')::uuid from jsonb_array_elements(old_set) x
                              where x->>'kind' = 'custom' and x->>'name' = nm limit 1)
    end;
    select x into prev from jsonb_array_elements(old_set) x
      where x->>'kind' = k::text and (x->>'goal_id')::uuid is not distinct from g
        and (k = 'saving' or (x->>'user_id')::uuid is not distinct from u) and (x->>'name') is not distinct from nm
      limit 1;
    if (l->>'art') is not null and (k <> 'custom' or not public.pick_art_ok('spend', l->>'art')) then
      raise exception 'bad_art' using errcode = '22023';
    end if;
    if (l->>'category') is not null and k not in ('custom', 'living') then
      raise exception 'bad_category' using errcode = '22023';
    end if;
    insert into public.split_line (split_id, space_id, kind, goal_id, user_id, name, amount, sort,
                                   in_checklist, category, art)
    values (
      split, sid, k, g, u, nm, (l->>'amount')::bigint, i,
      coalesce((l->>'in_checklist')::boolean, (prev->>'in_checklist')::boolean),
      case when l ? 'category' then l->>'category' else prev->>'category' end,
      -- 2026-12-18 직접 정하기 아이콘: 지출 줄만, 받은 값이 없으면 지우기 전 같은 줄의 값을 그대로
      case when k <> 'custom' then null when l ? 'art' then l->>'art' else prev->>'art' end
    );
    prev := null;
    i := i + 1;
  end loop;
  if old_lines is not null then
    perform public.log_split_changes(split, old_lines);
  end if;
  perform public.sync_checklist(split);
  return split;
end;
$$;

-- split_line_defaults
create or replace function public.split_line_defaults() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- 2026-12-03: 확인 목록에 넣기 고르기를 없앰. 입력과 상관없이 늘 true
  new.in_checklist := true;
  return new;
end;
$$;

-- sync_checklist
create or replace function public.sync_checklist(p_split uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.pay_checklist;
  today date := public.kst_today();
begin
  select c0.* into c from public.pay_checklist c0
    join public.salary_split s on s.id = p_split and s.is_active
    where c0.space_id = s.space_id and c0.owner_user_id is not distinct from s.owner_user_id
      and c0.cycle_end >= today and c0.state <> 'closed'
    order by c0.cycle_start, c0.id
    limit 1;
  if c.id is null then
    return;
  end if;
  delete from public.pay_check_line where checklist_id = c.id and state = 'wait';
  -- 2026-12-18: 지금 템플릿에 없는 줄은 확인·건너뜀 줄이어도 목록에서 뺀다(위 머리말)
  delete from public.pay_check_line x
    where x.checklist_id = c.id
      and not exists (
        select 1 from public.split_line l
        cross join lateral public.pay_line_shares(l.space_id, l.user_id, l.amount, l.starter_amount) p
        where l.split_id = p_split and l.in_checklist and p.planned > 0
          and (x.user_id is not distinct from p.who or x.user_id is null)
          and (x.split_line_id = l.id or (x.kind = l.kind
            and x.goal_id is not distinct from l.goal_id
            and x.name is not distinct from l.name)));
  insert into public.pay_check_line (checklist_id, space_id, split_line_id, kind, goal_id, user_id, name, planned, sort)
    select c.id, l.space_id, l.id, l.kind, l.goal_id, p.who, l.name, p.planned, l.sort
    from public.split_line l
    -- ADR 0013: ‘같이’ 줄은 사람마다 자기 몫 한 줄
    cross join lateral public.pay_line_shares(l.space_id, l.user_id, l.amount, l.starter_amount) p
    where l.split_id = p_split and l.in_checklist and p.planned > 0
      -- 이미 확인한 줄은 금액·상태를 그대로 둔다(줄이 템플릿에 남아 있는 한). 사람이 채워진 줄은 그 사람 것만,
      -- 아직 쪼개지지 않은 옛 줄(user_id null)은 두 사람 몫을 모두 막는다
      and not exists (
        select 1 from public.pay_check_line x
        where x.checklist_id = c.id
          and (x.user_id is not distinct from p.who or x.user_id is null)
          and (x.split_line_id = l.id or (x.kind = l.kind
            and x.goal_id is not distinct from l.goal_id
            and x.name is not distinct from l.name)));
  -- 체크·못 함 줄도 월급 계획 순서로(2026-11-09 W-01 순서 바꾸기)
  update public.pay_check_line x set sort = l.sort
    from public.split_line l
    where x.checklist_id = c.id and x.split_line_id = l.id and l.split_id = p_split and x.sort <> l.sort;
  update public.pay_checklist set split_id = p_split where id = c.id;
  perform public.checklist_restate(c.id);
end;
$$;

-- move_owned_rows(20270226090000 그대로, 자동 열만 뺌)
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

  -- 주인이 나인 저금과 모은 내역(사용할 곳 메모는 2026-12-30 없앰)
  select coalesce(array_agg(id), '{}') into goals from public.goal
    where space_id = p_from and owner_user_id = p_user;
  update public.goal set space_id = p_to where id = any (goals);
  update public.goal_move set space_id = p_to where goal_id = any (goals);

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


-- ── 5. pay_check_line.auto를 읽던 알림·지표 함수(2026-12-30 열을 지우며 조건만 뺌) ──

-- confirm_payday
CREATE OR REPLACE FUNCTION public.confirm_payday(p_checklist uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  sid uuid := (select space_id from public.app_user where id = auth.uid());
  today date := public.kst_today();
  c public.pay_checklist;
  late_ boolean;
  n integer;
  manual_before integer;
  manual_after integer;
  who text := (select nickname from public.app_user where id = auth.uid());
  other uuid;
  mixed boolean;
begin
  select * into c from public.pay_checklist where id = p_checklist for update;
  if c.id is null or c.space_id is distinct from sid then
    raise exception 'no_checklist' using errcode = '42501';
  end if;
  if c.owner_user_id is not null and c.owner_user_id <> uid then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if (select couple_state from public.couple_space where id = sid) = 'unlink_pending' and c.owner_user_id is null then
    raise exception 'unlink_pending' using errcode = '42501';
  end if;
  late_ := c.cycle_end < today;
  if (late_ and today > public.late_check_until(c.id)) or (not late_ and c.state = 'closed') then
    raise exception 'closed' using errcode = '22023';
  end if;
  select count(*) filter (where state = 'wait') into manual_before
    from public.pay_check_line where checklist_id = c.id;
  -- 남은 손 줄: 지금 사이클은 wait, 지난 사이클은 닫을 때 서버가 건너뜀으로 바꾼 줄(checked_by 없음)도
  update public.pay_check_line set state = 'checked', actual = null, checked_by = uid, checked_at = now(),
      on_behalf = false, late = late_
    where checklist_id = c.id
      and (state = 'wait' or (late_ and state = 'skipped' and checked_by is null))
      and public.pay_line_mine(kind::text, user_id, c.owner_user_id, c.space_id, uid);
  get diagnostics n = row_count;
  update public.pay_checklist set confirmed_at = now(), confirmed_by = uid where id = c.id;
  perform public.checklist_restate(c.id);
  -- 2026-11-20: 사람이 확인한 순간 그 사이클 월급을 수입 기록으로 한 번 넣음(자동 확인은 이 함수를 안 지남)
  perform public.pay_auto_income(c.id);
  select count(*) filter (where state = 'wait') into manual_after
    from public.pay_check_line where checklist_id = c.id;
  if not late_ and manual_before > 0 and manual_after = 0 and c.owner_user_id = uid then
    select id into other from public.app_user
      where space_id = c.space_id and status = 'active' and id <> uid limit 1;
    if other is not null then
      mixed := exists (select 1 from public.pay_check_line where checklist_id = c.id and state = 'skipped');
      perform public.notify(other, c.space_id, 'partner_done',
        coalesce(who || '님이', '파트너가') || ' ' || public.md_label(c.cycle_start) || ' 월 수입 확인을 마쳤어요', -- [확인 필요] 14 v2.2 표(2026-11-13 UX B ‘체크’ 말 없앰)
        null, '/salary?who=' || uid, null, uid, 'done:' || c.id);
    end if;
  end if;
  return n;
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
        and coalesce(l.actual, l.planned) > 0 and l.checked_at >= ws and l.checked_at < we)
    or exists (
      select 1 from public.goal_move g
      where g.space_id = p_space and g.deleted_at is null and g.kind = 'in' and g.amount > 0
        and (g.reason_code = 'auto' or g.money_in_id is not null)
        and g.created_at >= ws and g.created_at < we),
    exists (
      select 1 from public.pay_check_line l
      where l.checklist_id = any (coalesce(lists, '{}'))
        and (l.checked_by is not null or l.state = 'skipped'));
end;
$function$;

-- send_evening_notifications
CREATE OR REPLACE FUNCTION public.send_evening_notifications(p_today date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  today date := coalesce(p_today, public.kst_today());
  cl public.pay_checklist;
  u public.app_user;
  left_n integer;
  cnt integer := 0;
begin
  for cl in
    select x.* from public.pay_checklist x
    join public.couple_space s on s.id = x.space_id and s.deleted_at is null
    where x.cycle_end - 2 = today and x.state = 'open'
  loop
    for u in
      select x.* from public.app_user x
      where x.space_id = cl.space_id and x.status = 'active' and (cl.owner_user_id is null or x.id = cl.owner_user_id)
    loop
      -- 그 사람이 확인을 맡은 손 줄만(pay_line_mine: 합쳐서 남의 용돈 줄 빼고, 한 사람 관리형 관리하지 않는 쪽은 자기 줄만)
      select count(*) into left_n from public.pay_check_line l
        where l.checklist_id = cl.id and l.state = 'wait'
          and public.pay_line_mine(l.kind::text, l.user_id, cl.owner_user_id, cl.space_id, u.id);
      continue when left_n = 0;
      -- 2026-11-12 D3: 알림이 가리킨 체크리스트만 W-05에(기간이 지났거나 끝난 사이클이면 앱이 W-02로)
      perform public.notify(u.id, cl.space_id, 'review_due',
        public.md_label(cl.cycle_start) || ' 월 수입에서 확인할 게 ' || left_n || '개 남았어요', null, -- [확인 필요] v2.2 7-2
        '/salary/review?checklist=' || cl.id, 'clipboard-text', null, 'review:' || cl.id || ':' || u.id);
      cnt := cnt + 1;
    end loop;
  end loop;
  return cnt;
end;
$function$;

-- send_morning_notifications
CREATE OR REPLACE FUNCTION public.send_morning_notifications(p_today date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  today date := coalesce(p_today, public.kst_today());
  cl public.pay_checklist;
  a public.asset;
  iv public.invite;
  sp public.couple_space;
  u public.app_user;
  d date;
  n integer;
  title text;
  cnt integer := 0;
begin
  -- 월급날: 오늘 시작한 체크리스트의 주인(합쳐서 = 둘 다). v2.2: 그 사람이 확인을 맡은 손 줄(pay_line_mine)이 1개 이상일 때만(F8).
  -- 한 사람 관리형 관리하지 않는 쪽은 관리하는 사람 줄로는 받지 않음(2026-11-13 UX B H2). 없으면 진행 소식(send_progress_news)
  for cl in
    select x.* from public.pay_checklist x
    join public.couple_space s on s.id = x.space_id and s.deleted_at is null
    where x.cycle_start = today and x.state <> 'closed'
      and exists (select 1 from public.pay_check_line l where l.checklist_id = x.id)
  loop
    for u in
      select x.* from public.app_user x
      where x.space_id = cl.space_id and x.status = 'active' and (cl.owner_user_id is null or x.id = cl.owner_user_id)
    loop
      continue when not exists (select 1 from public.pay_check_line l
        where l.checklist_id = cl.id and public.pay_line_mine(l.kind::text, l.user_id, cl.owner_user_id, cl.space_id, u.id));
      perform public.notify(u.id, cl.space_id, 'payday', '오늘은 월 수입날이에요',
        '계획대로 됐는지 한 번만 확인해 주세요', -- [확인 필요] v2.2 7-2
        '/salary', 'calendar-check', null, 'payday:' || cl.id || ':' || u.id);
      cnt := cnt + 1;
    end loop;
  end loop;

  -- 만기 D-60(명의자, 공동 명의면 둘 다) / 전세 계약 만기 6개월 전(공동·전체 공개만 둘 다)
  for a in
    select x.* from public.asset x
    join public.couple_space s on s.id = x.space_id and s.deleted_at is null
    where x.deleted_at is null and x.status = 'held' and x.side = 'asset' and x.maturity_date is not null
      and ((x.kind = 'deposit_money' and x.maturity_date = (today + interval '6 months')::date)
        or (x.kind <> 'deposit_money' and x.maturity_date = today + 60))
  loop
    for u in
      select x.* from public.app_user x
      where x.space_id = a.space_id and x.status = 'active'
        and (a.owner <> 'person' or x.id = a.owner_user_id
          or (a.kind = 'deposit_money' and a.visibility = 'all'))
    loop
      if a.kind = 'deposit_money' then
        perform public.notify(u.id, a.space_id, 'jeonse_end', '전세 계약이 6개월 뒤 끝나요',
          '연장할지, 이사나 매수할지 정해 볼까요?', '/assets/' || a.id, 'house', null,
          'jeonse:' || a.id || ':' || a.maturity_date || ':' || u.id);
      else
        perform public.notify(u.id, a.space_id, 'maturity', public.ko_subj(a.name) || ' 두 달 뒤 만기예요', null,
          '/assets/' || a.id, 'piggy-bank', null, 'maturity:' || a.id || ':' || a.maturity_date || ':' || u.id);
      end if;
      cnt := cnt + 1;
    end loop;
  end loop;

  -- 만기일 당일: 만기된 돈 정리(F-04a) → 명의자(공동 명의면 둘 다). 전세 보증금은 빼고
  for a in
    select x.* from public.asset x
    join public.couple_space s on s.id = x.space_id and s.deleted_at is null
    where x.deleted_at is null and x.status = 'held' and x.side = 'asset'
      and x.kind <> 'deposit_money' and x.maturity_date = today
  loop
    for u in
      select x.* from public.app_user x
      where x.space_id = a.space_id and x.status = 'active' and (a.owner <> 'person' or x.id = a.owner_user_id)
    loop
      perform public.notify(u.id, a.space_id, 'matured', public.ko_subj(a.name) || ' 만기됐어요',
        '어디로 옮겼는지 알려 주세요', '/assets/' || a.id || '/matured', 'piggy-bank', null,
        'matured:' || a.id || ':' || a.maturity_date || ':' || u.id);
      cnt := cnt + 1;
    end loop;
  end loop;

  -- 연말정산 준비: 1월 둘째 주 월요일(8~14일 월요일), 결혼한 부부 두 사람 → 체크리스트 ‘연말정산’ 항목
  if extract(month from today) = 1 and extract(isodow from today) = 1 and extract(day from today) between 8 and 14 then
    for u in
      select x.* from public.app_user x
      join public.couple_space s on s.id = x.space_id and s.deleted_at is null and s.marriage_status = 'married'
      where x.status = 'active'
    loop
      perform public.notify(u.id, u.space_id, 'year_end_tax', '연말정산을 준비할 때예요',
        '공제를 누구에게 모을지 정해 볼까요?', '/settings/guides/check/year-end-tax', 'receipt', null,
        'tax:' || u.space_id || ':' || extract(year from today)::int || ':' || u.id);
      cnt := cnt + 1;
    end loop;
  end if;

  -- 초대 코드: 만료 3일·1일 전 리마인드, 만료 다음 날(아직 합류 전일 때만, 가장 최근 코드만)
  for iv in
    select distinct on (x.space_id) x.* from public.invite x
    join public.couple_space s on s.id = x.space_id and s.deleted_at is null and s.couple_state = 'not_joined'
    where x.used_at is null and x.created_by is not null
    order by x.space_id, x.created_at desc
  loop
    -- 누군가 합류하는 중(코드를 잡아 둠)이면 보내지 않음(D1)
    continue when iv.used_by is not null or (iv.reserved_by is not null and iv.reserved_until > now());
    select * into sp from public.couple_space where id = iv.space_id;
    n := (iv.expires_at at time zone 'Asia/Seoul')::date - today;
    if n in (3, 1) then
      perform public.notify(iv.created_by, iv.space_id, 'invite_remind', '초대 코드가 ' || n || '일 뒤 만료돼요',
        coalesce(sp.partner_nickname || '님에게', '파트너에게') || ' 다시 보내 볼까요?',
        '/settings/couple', 'user-plus', null, 'invite:' || iv.id || ':remind:' || n);
      cnt := cnt + 1;
    elsif n = -1 then
      perform public.notify(iv.created_by, iv.space_id, 'invite_expired', '초대 코드가 만료됐어요',
        '새 코드를 만들어 다시 보낼까요?', '/settings/couple', 'user-plus', null, 'invite:' || iv.id || ':expired');
      cnt := cnt + 1;
    end if;
  end loop;
  return cnt;
end;
$function$;

-- send_progress_news
create or replace function public.send_progress_news(p_today date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  today date := coalesce(p_today, public.kst_today());
  cl public.pay_checklist;
  u public.app_user;
  h record;
  cnt integer := 0;
begin
  for cl in
    select x.* from public.pay_checklist x
    join public.couple_space s on s.id = x.space_id and s.deleted_at is null
    where x.cycle_start = today and x.state <> 'closed'
  loop
    for u in
      select x.* from public.app_user x
      where x.space_id = cl.space_id and x.status = 'active' and (cl.owner_user_id is null or x.id = cl.owner_user_id)
        and public.push_kind_on(x.push_kinds, 'progress_news')
    loop
      -- 그 사람이 확인을 맡은 손 줄이 없을 때만(월급날 알림 대신, 2026-11-13 UX B H2: 관리하지 않는 쪽 포함)
      continue when exists (select 1 from public.pay_check_line l
        where l.checklist_id = cl.id and public.pay_line_mine(l.kind::text, l.user_id, cl.owner_user_id, cl.space_id, u.id));
      select * into h from public.progress_hero(u.id);
      continue when h.goal_id is null;
      perform public.notify(u.id, cl.space_id, 'progress_news', '월 수입날이에요', -- [확인 필요] v2.2 7-2
        h.name || ', 이번 달 저축·투자를 확인해 보세요', '/', 'piggy-bank', null,
        'progress:' || cl.id || ':' || u.id);
      cnt := cnt + 1;
      h := null;
    end loop;
  end loop;
  -- 날짜 없는 사람(확인 목록 없음): 매달 1일
  if extract(day from today) = 1 then
    for u in
      select x.* from public.app_user x
      join public.couple_space s on s.id = x.space_id and s.deleted_at is null
      where x.status = 'active' and x.payday_none and public.push_kind_on(x.push_kinds, 'progress_news')
        and public.cycle_day(x.space_id, case when true then null else x.id end) is null
    loop
      select * into h from public.progress_hero(u.id);
      continue when h.goal_id is null;
      perform public.notify(u.id, u.space_id, 'progress_news', '이번 달 진행 소식이에요', -- [확인 필요]
        h.name || ', 이번 달 저축·투자를 확인해 보세요', '/', 'piggy-bank', null,
        'progress:none:' || u.id || ':' || to_char(today, 'YYYY-MM'));
      cnt := cnt + 1;
      h := null;
    end loop;
  end if;
  return cnt;
end;
$function$;

-- check_pay_line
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
    perform public.saving_unachieve(l.goal_id);
  end if;
end;
$function$;

-- ── 4. 열 ──
alter table public.split_line drop column if exists auto_pay, drop column if exists auto_day;
alter table public.pay_check_line drop column if exists auto, drop column if exists auto_due;
alter table public.goal_move drop column if exists auto_line_id, drop column if exists auto_on;
