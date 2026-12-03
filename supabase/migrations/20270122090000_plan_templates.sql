-- 2026-12-03 사용자 결정(ADR 0012 ‘월급 계획 템플릿 여러 개와 이번 달 쓰는 템플릿’):
-- 월급 계획을 공간마다 여러 벌(최대 5벌) 두고, 그중 한 벌만 ‘이번 달 쓰는 템플릿’(활성)이다.
-- 확인 목록·홈·알림은 모두 활성 템플릿을 본다. 둘이 하나인 계획(ADR 0011)은 그대로이고 벌 수만 늘어난다.
-- spec 20 ‘템플릿 보관함(W-01t)’, DEV_GUIDE.
--
-- 스키마는 추가만(CLAUDE.md): 열 둘을 더하고, 공간마다 한 행이던 유니크 인덱스를 ‘활성 한 행’ 부분 유니크로 바꾼다.

-- name 기본값 ‘기본’: 이미 있던 행도, 서버가 조용히 만드는 첫 템플릿(save_split·합류·해제)도 이름을 갖는다
alter table public.salary_split
  add column if not exists name text not null default '기본' check (char_length(name) between 1 and 20),
  add column if not exists is_active boolean not null default true;
comment on column public.salary_split.name is '템플릿 이름(1~20자). 서버가 만드는 첫 템플릿은 ‘기본’';
comment on column public.salary_split.is_active is '이번 달 쓰는 템플릿. 공간·주인마다 하나(부분 유니크 인덱스)';

-- 옛 인덱스(공간·주인마다 한 행)를 활성 한 행만 막는 인덱스로. 인덱스뿐이라 데이터는 그대로
drop index if exists public.salary_split_owner_idx;
create unique index if not exists salary_split_active_idx
  on public.salary_split (space_id, coalesce(owner_user_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where is_active;
create index if not exists salary_split_space_idx on public.salary_split (space_id);

-- ==== 한 벌을 전제하던 함수들을 ‘활성 템플릿’ 기준으로 ====

-- 확인 목록은 활성 템플릿만 비춘다: 다른 템플릿을 고쳐도 이번 달 확인 목록은 그대로 (20261201090000_v22_check_loop.sql의 몸통을 그대로 두고 활성 템플릿만 쓰게 고침)
create or replace function public.sync_checklist(p_split uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.pay_checklist;
  today date := public.kst_today();
begin
  select c0.* into c from public.pay_checklist c0
    join public.salary_split s on s.id = p_split and s.is_active
    where c0.space_id = s.space_id and c0.owner_user_id is not distinct from s.owner_user_id
      and c0.cycle_start <= today and c0.cycle_end >= today;
  if c.id is null then
    return;
  end if;
  delete from public.pay_check_line where checklist_id = c.id and state = 'wait';
  insert into public.pay_check_line (checklist_id, space_id, split_line_id, kind, goal_id, user_id, name, planned, sort,
                                     auto, auto_due)
    select c.id, l.space_id, l.id, l.kind, l.goal_id, l.user_id, l.name, l.amount, l.sort,
      l.auto_pay, case when l.auto_pay then public.auto_due_date(c.cycle_start, c.cycle_end, l.auto_day) end
    from public.split_line l
    where l.split_id = p_split and l.amount > 0 and l.in_checklist
      and not exists (
        select 1 from public.pay_check_line x
        where x.checklist_id = c.id
          and (x.split_line_id = l.id or (x.kind = l.kind
            and x.goal_id is not distinct from l.goal_id
            and x.user_id is not distinct from l.user_id
            and x.name is not distinct from l.name)));
  -- 체크·못 함 줄도 월급 계획 순서로(2026-11-09 W-01 순서 바꾸기)
  update public.pay_check_line x set sort = l.sort
    from public.split_line l
    where x.checklist_id = c.id and x.split_line_id = l.id and l.split_id = p_split and x.sort <> l.sort;
  update public.pay_checklist set split_id = p_split where id = c.id;
  perform public.checklist_restate(c.id);
  perform public.confirm_auto_lines(c.id, today);
end;
$$;

-- 이번 사이클 확인 목록은 활성 템플릿으로 만든다 (20261226090000_w02_logic.sql의 몸통을 그대로 두고 활성 템플릿만 쓰게 고침)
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
  -- 첫 사이클 소급 없음(계약 2, D1): 월급 계획을 만들기 전에 시작한 사이클은 만들지 않음
  if from_ is not null and s < from_ then
    return null;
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
  -- ‘체크리스트에 넣기’를 끈 줄은 빼고(D2), 자동 줄은 나가는 날을 기다림(F7)
  insert into public.pay_check_line (checklist_id, space_id, split_line_id, kind, goal_id, user_id, name, planned, sort,
                                     auto, auto_due)
    select cl, sid, l.id, l.kind, l.goal_id, l.user_id, l.name, l.amount, l.sort,
      l.auto_pay, case when l.auto_pay then public.auto_due_date(s, e, l.auto_day) end
    from public.split_line l
    where l.split_id = split and l.amount > 0 and l.in_checklist;
  -- 예약 작업보다 늦게 만들어졌어도 이미 나간 자동 줄은 바로 확인
  perform public.confirm_auto_lines(cl, today);
  return cl;
end;
$$;

-- 매일 예약 작업도 활성 템플릿만 (20270117090000_joint_only_step2.sql의 몸통을 그대로 두고 활성 템플릿만 쓰게 고침)
create or replace function public.run_cycle_checklists(p_today date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r record;
  cnt integer := 0;
begin
  begin
    perform public.apply_salary_changes(p_today);
  exception when others then
    raise warning 'run_cycle_checklists apply_salary_changes: %', sqlerrm;
  end;
  for r in
    select s.space_id, s.owner_user_id
    from public.salary_split s
    join public.couple_space sp on sp.id = s.space_id and sp.deleted_at is null
    where s.owner_user_id is null and s.is_active
  loop
    begin
      if public.make_checklist(r.space_id, r.owner_user_id, p_today) is not null then
        cnt := cnt + 1;
      end if;
    exception when others then
      raise warning 'run_cycle_checklists % %: %', r.space_id, r.owner_user_id, sqlerrm;
    end;
  end loop;
  return cnt;
end;
$function$;

-- 줄 통째로 저장은 활성 템플릿 대상(다른 템플릿은 split_line_* RPC로 고친다) (20270116090000_drop_allowance_lines.sql의 몸통을 그대로 두고 활성 템플릿만 쓰게 고침)
create or replace function public.save_split(p_lines jsonb, p_owner uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  f record;
  after_amount bigint;
  keep jsonb := '[]'::jsonb;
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
    -- 남의 몫 줄: 같은 줄(용돈 = 사람, 저금 = 저금, 지출 = 이름)의 금액이 그대로여야 함
    for f in
      select o.kind, o.goal_id, o.user_id, o.name, o.amount, o.in_checklist, o.auto_pay, o.auto_day, o.category
      from public.split_line o
      where o.split_id = split and o.user_id is not null and o.user_id <> uid and o.kind not in ('send', 'allowance')
    loop
      select sum((x->>'amount')::bigint) into after_amount from jsonb_array_elements(p_lines) x
        where x->>'kind' = f.kind::text
          and case f.kind
            when 'saving' then (x->>'goal_id')::uuid = f.goal_id
            else btrim(x->>'name') = f.name and coalesce((x->>'user_id')::uuid, f.user_id) = f.user_id end;
      if after_amount is null then
        -- 빠진 남의 몫 줄은 지우지 않고 그대로 남김
        keep := keep || jsonb_build_array(to_jsonb(f));
      elsif after_amount <> f.amount then
        raise exception 'not_owner' using errcode = '42501';
      end if;
    end loop;
    select jsonb_agg(jsonb_build_object('kind', kind, 'goal_id', goal_id, 'user_id', user_id, 'name', name, 'amount', amount))
             filter (where kind <> 'send'),
           coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'goal_id', goal_id, 'user_id', user_id, 'name', name,
             'in_checklist', in_checklist, 'auto_pay', auto_pay, 'auto_day', auto_day, 'category', category)), '[]'::jsonb)
      into old_lines, old_set from public.split_line where split_id = split;
    update public.salary_split set updated_by = uid, updated_at = now(), version = version + 1 where id = split;
    select count(*) into old_customs from public.split_line where split_id = split and kind = 'custom';
    delete from public.split_line where split_id = split;
  else
    insert into public.salary_split (space_id, owner_user_id, updated_by) values (sid, null, uid) returning id into split;
  end if;

  for l in select * from jsonb_array_elements(p_lines) loop
    k := (l->>'kind')::public.split_line_kind;
    -- 2026-12-01: 용돈 줄은 받지 않음(생활비·고정지출과 같음, 옛 앱이 보내도 오류 없이 그 줄만 빠짐)
    continue when k in ('allowance', 'living', 'fixed');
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
    if (l->>'category') is not null and k not in ('custom', 'living') then
      raise exception 'bad_category' using errcode = '22023';
    end if;
    insert into public.split_line (split_id, space_id, kind, goal_id, user_id, name, amount, sort,
                                   in_checklist, auto_pay, auto_day, category)
    values (
      split, sid, k, g, u, nm, (l->>'amount')::bigint, i,
      coalesce((l->>'in_checklist')::boolean, (prev->>'in_checklist')::boolean),
      coalesce((l->>'auto_pay')::boolean, (prev->>'auto_pay')::boolean),
      case when l ? 'auto_day' then (l->>'auto_day')::smallint else (prev->>'auto_day')::smallint end,
      case when l ? 'category' then l->>'category' else prev->>'category' end
    );
    prev := null;
    i := i + 1;
  end loop;
  insert into public.split_line (split_id, space_id, kind, goal_id, user_id, name, amount, sort,
                                 in_checklist, auto_pay, auto_day, category)
    select split, sid, (x->>'kind')::public.split_line_kind, (x->>'goal_id')::uuid, (x->>'user_id')::uuid, x->>'name',
      (x->>'amount')::bigint, i + (row_number() over () - 1)::int, (x->>'in_checklist')::boolean,
      (x->>'auto_pay')::boolean, (x->>'auto_day')::smallint, x->>'category'
    from jsonb_array_elements(keep) x;
  if old_lines is not null then
    perform public.log_split_changes(split, old_lines);
  end if;
  perform public.sync_checklist(split);
  return split;
end;
$function$;

-- 저축·투자 항목을 만들면 활성 템플릿에 줄이 생긴다 (20270121090000_line_memo.sql의 몸통을 그대로 두고 활성 템플릿만 쓰게 고침)
create or replace function public.add_saving_item(
  p_name text, p_monthly bigint, p_target bigint default null, p_deadline date default null, p_start bigint default 0,
  p_owner uuid default null, p_memo text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sp public.couple_space;
  split uuid;
  gid uuid;
  nm text := btrim(coalesce(p_name, ''));
  mm text := nullif(btrim(p_memo), '');
  st bigint := coalesce(p_start, 0);
begin
  select c.* into sp from public.couple_space c
    join public.app_user u on u.space_id = c.id where u.id = uid;
  if sp.id is null then
    raise exception 'no_space' using errcode = '42501';
  end if;
  if sp.couple_state = 'unlink_pending' then
    raise exception 'unlink_pending' using errcode = '42501';
  end if;
  if char_length(nm) < 1 or char_length(nm) > 20 then
    raise exception 'bad_name' using errcode = '22023';
  end if;
  if mm is not null and char_length(mm) > 40 then
    raise exception 'bad_memo' using errcode = '22023';
  end if;
  if p_monthly is null or p_monthly < 0 or p_monthly > 99999999999 or p_monthly % 10000 <> 0 then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if p_target is not null and (p_target < 1 or p_target > 99999999999) then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if st < 0 or st > 99999999999 or (p_target is not null and st >= p_target) then
    raise exception 'bad_start' using errcode = '22023';
  end if;
  if p_deadline is not null and (p_target is null
      or p_deadline < date_trunc('month', public.kst_today())::date) then
    raise exception 'bad_deadline' using errcode = '22023';
  end if;
  if p_owner is not null and not exists (
      select 1 from public.app_user where id = p_owner and space_id = sp.id and status = 'active') then
    raise exception 'bad_owner' using errcode = '22023';
  end if;
  select id into split from public.salary_split where space_id = sp.id and owner_user_id is null and is_active;
  if split is null then
    raise exception 'no_split' using errcode = '22023';
  end if;
  insert into public.goal (space_id, template, name, kind, priority, target_amount, deadline, owner_user_id, created_by, start_saved, memo)
    values (sp.id, 'custom', nm, 'once',
      coalesce((select max(priority) + 1 from public.goal where space_id = sp.id), 1),
      p_target, case when p_deadline is null then null else date_trunc('month', p_deadline)::date end, p_owner, uid, st, mm)
    returning id into gid;
  if p_monthly > 0 then
    update public.split_line set amount = p_monthly where split_id = split and goal_id = gid;
    perform public.sync_checklist(split);
  end if;
  return gid;
end;
$$;

-- 합류 미리 보기는 활성 템플릿 (20270117090000_joint_only_step2.sql의 몸통을 그대로 두고 활성 템플릿만 쓰게 고침)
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
                   'saved', public.goal_saved(g.id)) order by g.priority, g.created_at)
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

-- 합류하며 합치는 줄도 활성 템플릿 (20270117090000_joint_only_step2.sql의 몸통을 그대로 두고 활성 템플릿만 쓰게 고침)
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
             'name', l.name, 'amount', l.amount, 'category', l.category, 'in_checklist', l.in_checklist,
             'auto_pay', l.auto_pay, 'auto_day', l.auto_day)) order by l.sort), '[]'::jsonb)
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
    set onboarding_step = case when p_lines is null then 'P-WAIT' else 'P-06' end,
        onboarding_done_at = coalesce(onboarding_done_at, now())
    where id = uid;
  update public.asset set owner_user_id = uid
    where space_id = sid and owner = 'person' and owner_user_id is null and created_by <> uid;
end;
$function$;

-- 연결 해제: 혼자 계획은 활성 템플릿에서만 만든다(다른 템플릿은 공간과 함께 사라짐) (20270117090000_joint_only_step2.sql의 몸통을 그대로 두고 활성 템플릿만 쓰게 고침)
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

  -- 주인이 나인 저금과 모은 내역·쓸 곳 메모
  select coalesce(array_agg(id), '{}') into goals from public.goal
    where space_id = p_from and owner_user_id = p_user;
  update public.goal set space_id = p_to where id = any (goals);
  update public.goal_move set space_id = p_to where goal_id = any (goals);
  update public.saving_note set space_id = p_to where goal_id = any (goals);

  -- 혼자 월급 계획: 내 용돈 + 주인이 나인 줄(설정 그대로)
  select id into js from public.salary_split where space_id = p_from and owner_user_id is null and is_active;
  insert into public.salary_split (space_id, owner_user_id, updated_by) values (p_to, null, p_user) returning id into ns;
  if js is not null then
    insert into public.split_line (split_id, space_id, kind, goal_id, user_id, name, amount, sort,
                                   in_checklist, auto_pay, auto_day, category)
      select ns, p_to, l.kind, l.goal_id, l.user_id, l.name, l.amount,
        (row_number() over (order by l.sort) - 1)::int, l.in_checklist, l.auto_pay, l.auto_day, l.category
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

-- ==== 새 RPC 넷: 템플릿 만들기·이름 바꾸기·지우기·이번 달 쓰기 ====

-- 템플릿 수 상한(ADR 0012 결정 1). core rules/plan-templates.ts와 같은 값
create or replace function public.plan_template_max() returns integer
language sql immutable set search_path = '' as $$ select 5 $$;

/*
 * 새 템플릿(2026-12-03 사용자 결정 “아예 새로 시작도 가능하고 복사도 가능하도록”):
 * p_copy_from이 있으면 그 템플릿 줄을 그대로 베끼고, 없으면 줄 없는 빈 템플릿. 새 템플릿은 활성이 아니다.
 */
create or replace function public.split_template_add(p_name text default null, p_copy_from uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := (select space_id from public.app_user where id = auth.uid());
  nm text := nullif(btrim(coalesce(p_name, '')), '');
  src public.salary_split;
  new_id uuid;
  cnt integer;
begin
  if sid is null then
    raise exception 'no_space' using errcode = '42501';
  end if;
  if (select couple_state from public.couple_space where id = sid) = 'unlink_pending' then
    raise exception 'unlink_pending' using errcode = '42501';
  end if;
  if nm is not null and char_length(nm) > 20 then
    raise exception 'bad_name' using errcode = '22023';
  end if;
  select count(*) into cnt from public.salary_split where space_id = sid and owner_user_id is null;
  if cnt >= public.plan_template_max() then
    raise exception 'too_many_templates' using errcode = '22023';
  end if;
  if p_copy_from is not null then
    select * into src from public.salary_split
      where id = p_copy_from and space_id = sid and owner_user_id is null;
    if src.id is null then
      raise exception 'no_split' using errcode = '42501';
    end if;
  end if;
  insert into public.salary_split (space_id, owner_user_id, updated_by, name, is_active, checklist_from)
    values (sid, null, uid, coalesce(nm, '새 템플릿'), false,
            (select checklist_from from public.salary_split
               where space_id = sid and owner_user_id is null and is_active))
    returning id into new_id;
  if src.id is not null then
    insert into public.split_line (split_id, space_id, kind, goal_id, user_id, name, amount, sort,
                                   in_checklist, category, memo)
      select new_id, l.space_id, l.kind, l.goal_id, l.user_id, l.name, l.amount, l.sort,
             l.in_checklist, l.category, l.memo
        from public.split_line l where l.split_id = src.id;
  end if;
  return new_id;
end;
$$;
revoke all on function public.split_template_add(text, uuid) from public, anon;
grant execute on function public.split_template_add(text, uuid) to authenticated;

-- 이름 바꾸기(1~20자)
create or replace function public.split_template_rename(p_split uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  sp public.salary_split := public.split_editable(p_split);
  nm text := nullif(btrim(coalesce(p_name, '')), '');
begin
  if nm is null or char_length(nm) > 20 then
    raise exception 'bad_name' using errcode = '22023';
  end if;
  update public.salary_split
    set name = nm, updated_by = auth.uid(), updated_at = now(), version = version + 1
    where id = sp.id;
end;
$$;
revoke all on function public.split_template_rename(uuid, text) from public, anon;
grant execute on function public.split_template_rename(uuid, text) to authenticated;

-- 지우기: 이번 달 쓰는 템플릿은 못 지운다(ADR 0012 결정 6). 줄은 cascade,
-- 이미 확인한 줄 기록(pay_check_line.split_line_id)은 on delete set null이라 그대로 남는다
create or replace function public.split_template_delete(p_split uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  sp public.salary_split := public.split_editable(p_split);
begin
  if sp.is_active then
    raise exception 'active_template' using errcode = '42501';
  end if;
  delete from public.salary_split where id = sp.id;
end;
$$;
revoke all on function public.split_template_delete(uuid) from public, anon;
grant execute on function public.split_template_delete(uuid) to authenticated;

/*
 * 이번 달 이 템플릿 쓰기(ADR 0012 결정 5): 활성을 옮기고 이번 사이클 확인 목록을 다시 맞춘다.
 * sync_checklist가 아직 확인하지 않은 줄(state='wait')만 지우고 다시 넣으므로,
 * 이미 확인했거나 건너뛴 줄(= 모은 금액에 반영된 줄)은 그대로 남는다.
 */
create or replace function public.split_template_use(p_split uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  sp public.salary_split := public.split_editable(p_split);
  was text;
begin
  if sp.is_active then
    return;
  end if;
  select name into was from public.salary_split
    where space_id = sp.space_id and owner_user_id is null and is_active;
  update public.salary_split set is_active = false
    where space_id = sp.space_id and owner_user_id is null and is_active;
  update public.salary_split
    set is_active = true, updated_by = auth.uid(), updated_at = now(), version = version + 1
    where id = sp.id;
  perform public.sync_checklist(sp.id);
  -- 상대에게 알림 + 활동 기록(제안·승인 없음). 되돌리기는 다시 고르면 되므로 raw 값은 두지 않는다
  perform public.log_partner_change(sp.space_id, 'split', sp.id, 'template', '이번 달 월급 계획',
    coalesce(was, ''), coalesce(sp.name, ''), true, '/salary/plan', null, null);
end;
$$;
revoke all on function public.split_template_use(uuid) from public, anon;
grant execute on function public.split_template_use(uuid) to authenticated;
