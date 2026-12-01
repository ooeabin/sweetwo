-- 2026-12-01 사용자 결정(출시 전, 실사용자 데이터 없음): 용돈 줄(kind allowance)을 없앰. ADR 0011 고친 점, spec 06 3-2·20 ‘용돈 줄 없앰’.
-- 용돈은 다른 지출처럼 사람이 직접 추가하는 줄(W-01e 칩 등)로만. enum 값·열은 그대로(2단계 원칙, 고정지출·생활비와 같음).
-- 1) kind allowance 줄과 그 확인 목록 줄(확인 기록 포함)을 지우고 확인 목록 상태를 다시 셈(저금 모은 금액은 저금 줄만 셈하므로 영향 없음)
-- 2) kind allowance 입력은 무시(BEFORE 트리거 null, save_split은 건너뜀). split_line_add는 bad_kind(직접 추가 줄만 받음)
-- 3) 용돈 전용 규칙 없앰: 사람마다 1줄(split_line_add duplicate_line), 지울 수 없음(split_line_delete keep_allowance),
--    save_split의 ‘용돈 = 사람’ 같은 줄 판정

create temporary table allowance_lists on commit drop as
  select distinct checklist_id from public.pay_check_line
  where kind = 'allowance' or split_line_id in (select id from public.split_line where kind = 'allowance');

delete from public.pay_check_line
  where kind = 'allowance' or split_line_id in (select id from public.split_line where kind = 'allowance');
delete from public.split_line where kind = 'allowance';

do $$
declare c uuid;
begin
  for c in select checklist_id from allowance_lists loop
    perform public.checklist_restate(c);
  end loop;
end;
$$;

create or replace function public.split_line_living_category() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.kind in ('living', 'fixed', 'allowance') then
    return null;
  elsif new.kind <> 'custom' then
    new.category := null;
  end if;
  return new;
end;
$$;

create or replace function public.pay_check_line_no_living() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.kind in ('living', 'fixed', 'allowance') then
    return null;
  end if;
  return new;
end;
$$;

-- 줄 추가: 직접 추가 줄(custom)만(저금 줄은 add_saving_item)
create or replace function public.split_line_add(p_split uuid, p_kind public.split_line_kind, p_amount bigint,
  p_name text default null, p_user uuid default null, p_sort integer default null, p_category text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  sp public.salary_split;
  nm text := nullif(btrim(p_name), '');
  who uuid;
  last integer;
  pos integer;
  old jsonb;
  nid uuid;
begin
  sp := public.split_editable(p_split);
  if p_kind <> 'custom' then
    raise exception 'bad_kind' using errcode = '22023';
  end if;
  if not public.split_amount_ok(p_amount) then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if nm is null or char_length(nm) > 20 then
    raise exception 'bad_name' using errcode = '22023';
  end if;
  if (select count(*) from public.split_line where split_id = sp.id and kind = 'custom') >= 20 then
    raise exception 'too_many_custom' using errcode = '22023';
  end if;
  if exists (select 1 from public.split_line where split_id = sp.id and kind = 'custom' and name = nm) then
    raise exception 'duplicate_line' using errcode = '22023';
  end if;
  -- 누구 몫: null = 같이, 같은 공간 사람(나·상대)
  who := p_user;
  if who is not null and not exists (
      select 1 from public.app_user where id = who and space_id = sp.space_id and status = 'active') then
    raise exception 'bad_user' using errcode = '22023';
  end if;
  old := public.split_lines_json(sp.id);
  select coalesce(max(sort), -1) into last from public.split_line where split_id = sp.id;
  pos := case when p_sort is null then last + 1 else greatest(0, least(p_sort, last + 1)) end;
  update public.split_line set sort = sort + 1 where split_id = sp.id and sort >= pos;
  insert into public.split_line (split_id, space_id, kind, user_id, name, amount, sort, category)
    values (sp.id, sp.space_id, p_kind, who, nm, p_amount, pos, p_category)
    returning id into nid;
  perform public.split_touch(sp.id);
  perform public.log_split_changes(sp.id, old);
  perform public.sync_checklist(sp.id);
  return nid;
end;
$$;

-- 줄 지우기: 용돈 줄만 못 지우던 규칙(keep_allowance) 없앰
create or replace function public.split_line_delete(p_line uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  l public.split_line;
  sp public.salary_split;
  old jsonb;
begin
  select * into l from public.split_line where id = p_line;
  if l.id is null then
    raise exception 'no_split' using errcode = '42501';
  end if;
  sp := public.split_editable(l.split_id);
  if l.kind = 'send' then
    raise exception 'send_locked' using errcode = '42501';
  end if;
  if not public.line_owner_ok(l.user_id) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if l.kind = 'saving' then
    perform public.saving_item_stop(l.goal_id);
    perform public.split_touch(sp.id);
    return;
  end if;
  old := public.split_lines_json(sp.id);
  delete from public.split_line where id = l.id;
  perform public.split_touch(sp.id);
  perform public.log_split_changes(sp.id, old);
  perform public.sync_checklist(sp.id);
end;
$$;

-- 월급 계획 한 번에 저장: 용돈 줄은 건너뜀, ‘용돈 = 사람’ 같은 줄 판정 없앰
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

  select id into split from public.salary_split where space_id = sid and owner_user_id is null;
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
